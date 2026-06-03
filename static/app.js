const chatMessages = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");

const cardReceitas = document.getElementById("card-receitas");
const cardDespesas = document.getElementById("card-despesas");
const cardLucro = document.getElementById("card-lucro");
const tetoTexto = document.getElementById("teto-texto");
const tetoProgress = document.getElementById("teto-progress");
const badgeTeto = document.getElementById("badge-teto");

const envDas = document.getElementById("env-das");
const envReserva = document.getElementById("env-reserva");
const envDisponivel = document.getElementById("env-disponivel");
const envelopeDas = document.getElementById("envelope-das");
const badgeDas = document.getElementById("badge-das");
const dasLembrete = document.getElementById("das-lembrete");

const pricingForm = document.getElementById("precificacao-form");
const pricingResults = document.getElementById("pricing-results");

const TETO_MEI = 81000;

// ── Navegação entre views ────────────────────

document.getElementById("btn-precificacao").addEventListener("click", () => {
  document.getElementById("view-principal").classList.remove("active");
  document.getElementById("view-precificacao").classList.add("active");
});

document.getElementById("btn-voltar").addEventListener("click", () => {
  document.getElementById("view-precificacao").classList.remove("active");
  document.getElementById("view-principal").classList.add("active");
});

// ── Helpers ──────────────────────────────────

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));
}

function addBubble(text, from = "bot") {
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${from}`;
  bubble.textContent = text;
  chatMessages.appendChild(bubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addTypingIndicator() {
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble bot typing";
  bubble.id = "typing-indicator";
  bubble.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
  chatMessages.appendChild(bubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTypingIndicator() {
  const el = document.getElementById("typing-indicator");
  if (el) el.remove();
}

function summarizeTransaction(item) {
  const tipoTxt = item.tipo === "receita" ? "Receita" : "Gasto";
  const descricao = item.descricao ? ` — ${item.descricao}` : "";
  return `${tipoTxt}: ${formatCurrency(item.valor)}${descricao}`;
}

// ── Dashboard ────────────────────────────────

function updateDashboardFromData(d) {
  cardReceitas.textContent = formatCurrency(d.total_receitas);
  cardDespesas.textContent = formatCurrency(d.total_despesas);
  cardLucro.textContent = formatCurrency(d.lucro_real);

  const pct = Number(d.teto_mei_percentual);
  const receitas_ano = d.receitas_ano != null ? Number(d.receitas_ano) : (pct / 100 * TETO_MEI);
  tetoTexto.textContent = `${formatCurrency(receitas_ano)} de ${formatCurrency(TETO_MEI)} — ${pct.toFixed(2)}%`;
  tetoProgress.style.width = `${Math.min(pct, 100)}%`;
  tetoProgress.classList.toggle("alerta", pct >= 80);
  badgeTeto.classList.toggle("hidden", pct <= 80);

  envDas.textContent = formatCurrency(d.das_acumulado);
  envReserva.textContent = formatCurrency(d.reserva_acumulada);
  envDisponivel.textContent = formatCurrency(d.disponivel_acumulado);

  const dasPositivo = Number(d.das_acumulado) > 0;
  envelopeDas.classList.toggle("alerta", dasPositivo);
  badgeDas.classList.toggle("hidden", !dasPositivo);
  dasLembrete.classList.toggle("hidden", !dasPositivo);
}

async function loadDashboard() {
  try {
    const response = await fetch("/api/dashboard");
    const result = await response.json();
    if (!result.success) throw new Error(result.error);
    updateDashboardFromData(result.data);
  } catch (_) {
    // silent — dashboard starts em zero
  }
}

// ── Chat ─────────────────────────────────────

async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text) return;

  addBubble(text, "user");
  chatInput.value = "";
  chatSend.disabled = true;
  addTypingIndicator();

  try {
    const response = await fetch("/api/mensagem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem: text }),
    });

    removeTypingIndicator();
    const result = await response.json();

    if (!result.success) {
      addBubble(result.error || "Não consegui registrar agora.", "bot");
      return;
    }

    const data = result.data;
    const interpretacao = data.interpretacao || {};

    if (interpretacao.tipo === "multiplas") {
      addBubble(interpretacao.confirmacao || "Registrei múltiplas movimentações.", "bot");

      (data.transacoes_registradas || []).forEach((item) => {
        addBubble(summarizeTransaction(item), "bot");
      });

      (data.envelopes_receitas || []).forEach((env) => {
        addBubble(
          `Caixinha de ${env.descricao} → Imposto: ${formatCurrency(env.das)} | Reserva: ${formatCurrency(env.reserva)} | Você pode gastar: ${formatCurrency(env.disponivel)}`,
          "bot"
        );
      });
    } else {
      addBubble(interpretacao.confirmacao || "Registro processado.", "bot");

      if (data.envelopes) {
        const { das, reserva, disponivel } = data.envelopes;
        addBubble(
          `Caixinha → Imposto: ${formatCurrency(das)} | Reserva: ${formatCurrency(reserva)} | Você pode gastar: ${formatCurrency(disponivel)}`,
          "bot"
        );
      }
    }

    if (data.dashboard) {
      updateDashboardFromData(data.dashboard);
    } else {
      loadDashboard();
    }
  } catch (_) {
    removeTypingIndicator();
    addBubble("Tive um problema de conexão. Tenta novamente em instantes.", "bot");
  } finally {
    chatSend.disabled = false;
    chatInput.focus();
  }
}

chatSend.addEventListener("click", sendMessage);
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); sendMessage(); }
});

// ── Precificação ──────────────────────────────

async function calculatePricing(event) {
  event.preventDefault();

  const formData = new FormData(pricingForm);
  const payload = {
    nome:         formData.get("nome") || "",
    materiais:    Number(formData.get("materiais") || 0),
    energia:      Number(formData.get("energia") || 0),
    embalagem:    Number(formData.get("embalagem") || 0),
    deslocamento: Number(formData.get("deslocamento") || 0),
    horas:        Number(formData.get("horas") || 0),
    valor_hora:   Number(formData.get("valor_hora") || 0),
    margem:       Number(formData.get("margem") || 20),
  };

  try {
    const response = await fetch("/api/precificacao", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const result = await response.json();
    if (!result.success) throw new Error(result.error || "Erro no cálculo");

    const p = result.data;
    const det = p.detalhe;

    pricingResults.innerHTML = `
      <article class="pricing-item">
        <h4>Preço mínimo</h4>
        <strong>${formatCurrency(p.preco_minimo)}</strong>
        <p>${p.explicacao_minimo}</p>
      </article>
      <article class="pricing-item">
        <h4>Preço justo</h4>
        <strong>${formatCurrency(p.preco_justo)}</strong>
        <p>${p.explicacao_justo}</p>
      </article>
      <article class="pricing-item">
        <h4>Preço ideal</h4>
        <strong>${formatCurrency(p.preco_ideal)}</strong>
        <p>${p.explicacao_ideal}</p>
      </article>
      <div class="pricing-detalhe">
        <p class="custo-total">Custo total: ${formatCurrency(p.custo_total)}</p>
        <p>Materiais / insumos: ${formatCurrency(det.materiais)}</p>
        <p>Energia, gás ou água: ${formatCurrency(det.energia)}</p>
        <p>Embalagem: ${formatCurrency(det.embalagem)}</p>
        <p>Deslocamento: ${formatCurrency(det.deslocamento)}</p>
        <p>Mão de obra (${det.horas}h × ${formatCurrency(det.valor_hora)}): ${formatCurrency(det.mao_de_obra)}</p>
      </div>
    `;
    pricingResults.classList.remove("hidden");
    pricingResults.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (error) {
    pricingResults.innerHTML = `<p>${error.message}</p>`;
    pricingResults.classList.remove("hidden");
  }
}

pricingForm.addEventListener("submit", calculatePricing);

// ── Init ──────────────────────────────────────

addBubble("Oi! Me conta uma entrada ou saída em texto livre que eu registro pra você.", "bot");
loadDashboard();
