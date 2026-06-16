"""
Fala MEI MVP - Como rodar localmente
1) Crie e ative um ambiente virtual Python (opcional, mas recomendado)
2) Instale dependências: pip install -r requirements.txt
3) Configure a chave da Groq no arquivo .env (GROQ_API_KEY=...)
4) Execute: python app.py
5) Abra no navegador: http://127.0.0.1:5000
"""

import logging
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

from ai import interpretar_mensagem
from database import delete_transacao, get_dashboard_data, get_transacoes, init_db, insert_transacao

load_dotenv()

app = Flask(__name__)
init_db()

logging.basicConfig(level=logging.INFO)

TETO_MEI_ANUAL = float(os.getenv("TETO_MEI_ANUAL", "81000"))
DAS_PERCENTUAL = float(os.getenv("DAS_PERCENTUAL", "0.06"))
RESERVA_PERCENTUAL = float(os.getenv("RESERVA_PERCENTUAL", "0.10"))
DISPONIVEL_PERCENTUAL = max(0.0, 1 - DAS_PERCENTUAL - RESERVA_PERCENTUAL)


def error_response(message, status_code=400):
    return jsonify({"success": False, "error": message}), status_code


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/mensagem", methods=["POST"])
def api_mensagem():
    try:
        payload = request.get_json(silent=True) or {}
        mensagem = str(payload.get("mensagem", "")).strip()

        if not mensagem:
            return error_response("Envie uma mensagem para registrar uma movimentação.", 400)

        ia_result = interpretar_mensagem(mensagem)
        envelopes = None
        transacao_id = None
        transacoes_registradas = []
        envelopes_receitas = []

        if ia_result.get("tipo") == "multiplas":
            for item in ia_result.get("transacoes", []):
                if item.get("tipo") == "gasto":
                    item["tipo"] = "despesa"
                if item.get("tipo") not in {"receita", "despesa"}:
                    continue
                if float(item.get("valor", 0)) <= 0:
                    continue

                item_id = insert_transacao(
                    item["tipo"],
                    float(item["valor"]),
                    item.get("descricao", ""),
                    item.get("categoria", ""),
                )
                transacoes_registradas.append(
                    {
                        "id": item_id,
                        "tipo": item["tipo"],
                        "valor": float(item["valor"]),
                        "descricao": item.get("descricao", ""),
                        "categoria": item.get("categoria", ""),
                    }
                )

                if item["tipo"] == "receita":
                    valor = float(item["valor"])
                    envelopes_receitas.append(
                        {
                            "descricao": item.get("descricao", "Receita"),
                            "das": round(valor * DAS_PERCENTUAL, 2),
                            "reserva": round(valor * RESERVA_PERCENTUAL, 2),
                            "disponivel": round(valor * DISPONIVEL_PERCENTUAL, 2),
                        }
                    )

        elif ia_result.get("tipo") in {"receita", "despesa", "gasto"} and ia_result.get("valor", 0) > 0:
            if ia_result.get("tipo") == "gasto":
                ia_result["tipo"] = "despesa"
            transacao_id = insert_transacao(
                ia_result["tipo"],
                float(ia_result["valor"]),
                ia_result.get("descricao", ""),
                ia_result.get("categoria", ""),
            )

            if ia_result["tipo"] == "receita":
                valor = float(ia_result["valor"])
                envelopes = {
                    "das": round(valor * DAS_PERCENTUAL, 2),
                    "reserva": round(valor * RESERVA_PERCENTUAL, 2),
                    "disponivel": round(valor * DISPONIVEL_PERCENTUAL, 2),
                }

        dashboard = get_dashboard_data(TETO_MEI_ANUAL, DAS_PERCENTUAL, RESERVA_PERCENTUAL)

        return jsonify(
            {
                "success": True,
                "data": {
                    "mensagem_usuario": mensagem,
                    "interpretacao": ia_result,
                    "transacao_id": transacao_id,
                    "transacoes_registradas": transacoes_registradas,
                    "envelopes": envelopes,
                    "envelopes_receitas": envelopes_receitas,
                    "dashboard": dashboard,
                },
            }
        )
    except Exception as exc:
        logging.exception("Erro em /api/mensagem: %s", exc)
        return error_response("Não consegui processar sua mensagem agora. Tente novamente.", 500)


@app.route("/api/dashboard", methods=["GET"])
def api_dashboard():
    try:
        dashboard = get_dashboard_data(TETO_MEI_ANUAL, DAS_PERCENTUAL, RESERVA_PERCENTUAL)
        return jsonify({"success": True, "data": dashboard})
    except Exception as exc:
        logging.exception("Erro em /api/dashboard: %s", exc)
        return error_response("Não foi possível carregar o dashboard no momento.", 500)


@app.route("/api/transacoes", methods=["GET"])
def api_transacoes():
    try:
        limit = int(request.args.get("limit", 50))
        txs = get_transacoes(limit)
        return jsonify({"success": True, "data": txs})
    except Exception as exc:
        logging.exception("Erro em /api/transacoes: %s", exc)
        return error_response("Não foi possível carregar as transações.", 500)


@app.route("/api/transacoes/<int:transacao_id>", methods=["DELETE"])
def api_delete_transacao(transacao_id):
    try:
        ok = delete_transacao(transacao_id)
        if not ok:
            return error_response("Transação não encontrada.", 404)
        return jsonify({"success": True})
    except Exception as exc:
        logging.exception("Erro ao deletar transação: %s", exc)
        return error_response("Não foi possível deletar a transação.", 500)


@app.route("/api/precificacao", methods=["POST"])
def api_precificacao():
    try:
        payload = request.get_json(silent=True) or {}

        nome = str(payload.get("nome", "") or "").strip()
        materiais = float(payload.get("materiais", 0) or 0)
        energia = float(payload.get("energia", 0) or 0)
        embalagem = float(payload.get("embalagem", 0) or 0)
        deslocamento = float(payload.get("deslocamento", 0) or 0)
        horas = float(payload.get("horas", 0) or 0)
        valor_hora = float(payload.get("valor_hora", 0) or 0)
        margem = float(payload.get("margem", 20) or 20)

        mao_de_obra = horas * valor_hora
        custo_total = materiais + energia + embalagem + deslocamento + mao_de_obra

        preco_minimo = custo_total
        preco_justo = custo_total * (1 + margem / 100)
        preco_ideal = preco_justo * 1.15

        resultado = {
            "nome": nome,
            "custo_total": round(custo_total, 2),
            "preco_minimo": round(preco_minimo, 2),
            "preco_justo": round(preco_justo, 2),
            "preco_ideal": round(preco_ideal, 2),
            "explicacao_minimo": "Abaixo desse valor você está pagando para trabalhar.",
            "explicacao_justo": "Cobre seus custos e garante o lucro que você quer.",
            "explicacao_ideal": "O valor recomendado para crescer com segurança.",
            "detalhe": {
                "materiais": round(materiais, 2),
                "energia": round(energia, 2),
                "embalagem": round(embalagem, 2),
                "deslocamento": round(deslocamento, 2),
                "horas": horas,
                "valor_hora": round(valor_hora, 2),
                "mao_de_obra": round(mao_de_obra, 2),
            },
        }

        return jsonify({"success": True, "data": resultado})
    except ValueError:
        return error_response("Preencha apenas números válidos nos campos de precificação.", 400)
    except Exception as exc:
        logging.exception("Erro em /api/precificacao: %s", exc)
        return error_response("Não foi possível calcular a precificação agora.", 500)


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
