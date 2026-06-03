import json
import logging
import os
import re

import requests

SYSTEM_PROMPT = """Você é o assistente financeiro do Fala MEI, uma plataforma para microempreendedores individuais brasileiros.

Seu trabalho é interpretar mensagens em linguagem natural e extrair informações financeiras.

SEMPRE responda APENAS com um objeto JSON válido, sem texto adicional, sem markdown, sem explicações.

Se a mensagem contiver uma transação financeira clara, retorne:
{
  "tipo": "receita" ou "gasto",
  "valor": número (float, sem R$),
  "descricao": "descrição curta e clara da transação",
  "categoria": "categoria simples em português",
  "confirmacao": "mensagem amigável confirmando o registro para o MEI"
}

Se a mensagem for ambígua, fora do escopo financeiro ou impossível de interpretar, retorne:
{
  "tipo": "orientacao",
  "valor": 0,
  "descricao": "",
  "categoria": "",
  "confirmacao": "mensagem orientando o usuário sobre como registrar corretamente"
}

Regras:
- Valores sempre como número (ex: 150.00, não "R$ 150")
- Descrições curtas (máximo 60 caracteres)
- Categorias simples: "serviço", "produto", "material", "transporte", "alimentação", "imposto", "outros"
- A mensagem de confirmação deve ser em português informal, empática, sem jargão contábil"""


def _resolve_models():
    primary = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant").strip()
    fallbacks = ["llama-3.1-8b-instant", "llama-3.3-70b-versatile"]

    models = []
    if primary:
        models.append(primary)

    for model in fallbacks:
        if model not in models:
            models.append(model)

    return models


def _extract_json(text):
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if match:
            return json.loads(match.group(0))
        raise


def _normalize_response(data):
    tipo = str(data.get("tipo", "orientacao")).strip().lower()
    descricao = str(data.get("descricao", "")).strip()[:60]
    categoria = str(data.get("categoria", "")).strip().lower()
    confirmacao = str(data.get("confirmacao", "")).strip()

    try:
        valor = float(data.get("valor", 0) or 0)
    except (TypeError, ValueError):
        valor = 0.0

    allowed_types = {"receita", "despesa", "gasto", "orientacao"}
    allowed_categories = {
        "servico": "serviço",
        "serviço": "serviço",
        "produto": "produto",
        "material": "material",
        "transporte": "transporte",
        "alimentacao": "alimentação",
        "alimentação": "alimentação",
        "imposto": "imposto",
        "outros": "outros",
    }

    if tipo not in allowed_types:
        tipo = "orientacao"

    categoria_final = allowed_categories.get(categoria, "")

    if tipo in {"receita", "despesa", "gasto"} and (valor <= 0 or not descricao):
        tipo = "orientacao"
        valor = 0.0
        descricao = ""
        categoria_final = ""

    if tipo == "orientacao":
        valor = 0.0
        descricao = ""
        categoria_final = ""
        if not confirmacao:
            confirmacao = "Não entendi totalmente. Me fala algo como: recebi 150 de um serviço hoje."

    return {
        "tipo": tipo,
        "valor": round(valor, 2),
        "descricao": descricao,
        "categoria": categoria_final,
        "confirmacao": confirmacao,
    }


def _segment_message(mensagem):
    raw = mensagem.strip()
    if not raw:
        return []

    split_pattern = r"\b(?:mas|por[eé]m|logo ap[oó]s|depois|em seguida)\b"
    parts = [p.strip(" ,.;") for p in re.split(split_pattern, raw, flags=re.IGNORECASE)]
    parts = [p for p in parts if p]

    value_count = len(re.findall(r"\d+[\.,]?\d*", raw))
    if value_count >= 2 and len(parts) >= 2:
        return parts

    return [raw]


def _call_groq_single(mensagem, api_key):
    models = _resolve_models()
    last_error = None

    for model in models:
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": mensagem},
                ],
                "temperature": 0.1,
            },
            timeout=20,
        )

        if response.ok:
            data = response.json()
            content = data["choices"][0]["message"]["content"]
            parsed = _extract_json(content)
            return _normalize_response(parsed)

        try:
            error_payload = response.json()
        except ValueError:
            error_payload = {}

        error_code = (
            error_payload.get("error", {}).get("code") if isinstance(error_payload, dict) else None
        )

        if response.status_code == 400 and error_code == "model_decommissioned":
            logging.warning("Modelo Groq descontinuado: %s. Tentando fallback.", model)
            last_error = requests.HTTPError(
                f"Modelo descontinuado: {model}", response=response
            )
            continue

        response.raise_for_status()

    if last_error:
        raise last_error

    raise requests.RequestException("Nenhum modelo disponível retornou sucesso.")


def interpretar_mensagem(mensagem, api_key=None):
    if not mensagem or not mensagem.strip():
        return {
            "tipo": "orientacao",
            "valor": 0,
            "descricao": "",
            "categoria": "",
            "confirmacao": "Me conta a transação com valor e contexto, por exemplo: recebi 120 por um corte.",
        }

    api_key = api_key or os.getenv("GROQ_API_KEY", "")

    if not api_key or api_key == "sua_chave_aqui":
        return {
            "tipo": "orientacao",
            "valor": 0,
            "descricao": "",
            "categoria": "",
            "confirmacao": "Configure sua GROQ_API_KEY no .env para interpretar automaticamente as mensagens.",
        }

    try:
        segments = _segment_message(mensagem)

        if len(segments) == 1:
            return _call_groq_single(segments[0], api_key)

        transacoes = []
        orientacoes = []

        for segment in segments:
            result = _call_groq_single(segment, api_key)
            if result.get("tipo") in {"receita", "despesa"} and float(result.get("valor", 0)) > 0:
                transacoes.append(result)
            else:
                orientacoes.append(result.get("confirmacao", ""))

        if transacoes:
            return {
                "tipo": "multiplas",
                "transacoes": transacoes,
                "confirmacao": f"Perfeito! Registrei {len(transacoes)} movimentações na mesma mensagem.",
                "orientacoes": [o for o in orientacoes if o],
            }

        return {
            "tipo": "orientacao",
            "valor": 0,
            "descricao": "",
            "categoria": "",
            "confirmacao": "Não consegui separar movimentações válidas. Tenta algo como: recebi 200 e paguei 50.",
        }

    except json.JSONDecodeError as exc:
        logging.exception("JSON inválido retornado pela IA: %s", exc)
        return {
            "tipo": "orientacao",
            "valor": 0,
            "descricao": "",
            "categoria": "",
            "confirmacao": "Não consegui interpretar com segurança. Tenta algo como: paguei 80 em material.",
        }
    except requests.RequestException as exc:
        logging.exception("Falha na API Groq: %s", exc)
        return {
            "tipo": "orientacao",
            "valor": 0,
            "descricao": "",
            "categoria": "",
            "confirmacao": "A IA está indisponível no momento. Tenta de novo em instantes.",
        }
    except Exception as exc:
        logging.exception("Erro inesperado ao interpretar mensagem: %s", exc)
        return {
            "tipo": "orientacao",
            "valor": 0,
            "descricao": "",
            "categoria": "",
            "confirmacao": "Tive um problema para processar sua mensagem. Vamos tentar novamente?",
        }
