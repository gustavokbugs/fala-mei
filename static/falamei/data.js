// ── Fala MEI · dados via Flask API ──
(function () {
  const TETO = 81000;
  const DAS = 0.06, RESERVA = 0.10;
  const META_MES = TETO / 12;

  const fmt = (v) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));

  const fmtShort = (v) => {
    v = Number(v || 0);
    if (Math.abs(v) >= 1000) return "R$ " + (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
    return fmt(v);
  };

  async function loadTransacoes() {
    const r = await fetch("/api/transacoes?limit=50");
    const json = await r.json();
    return json.success ? json.data : [];
  }

  async function loadDashboard() {
    const r = await fetch("/api/dashboard");
    const json = await r.json();
    return json.success ? json.data : null;
  }

  async function sendMensagem(mensagem) {
    const r = await fetch("/api/mensagem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem }),
    });
    return r.json();
  }

  async function deleteTransacao(id) {
    const r = await fetch(`/api/transacoes/${id}`, { method: "DELETE" });
    return r.json();
  }

  // Build summarize-like object from backend dashboard data
  function buildSummary(dash, txs) {
    const now = new Date();
    const sameDay = (d) => {
      const x = new Date(d);
      return x.getFullYear() === now.getFullYear() && x.getMonth() === now.getMonth() && x.getDate() === now.getDate();
    };
    let hojeNet = 0, hojeCount = 0;
    for (const t of txs) {
      if (sameDay(t.quando)) {
        hojeNet += t.tipo === "receita" ? t.valor : -t.valor;
        hojeCount++;
      }
    }

    const recebeu = dash.total_receitas;
    const gastou = dash.total_despesas;
    const lucro = dash.lucro_real;
    const ano = dash.receitas_ano;
    const pct = dash.teto_mei_percentual;
    const das = dash.das_acumulado;
    const reserva = dash.reserva_acumulada;
    const livre = dash.disponivel_acumulado;
    const fillPct = Math.max(4, Math.min(100, (recebeu / META_MES) * 100));

    return {
      recebeu, gastou, lucro,
      hojeNet, hojeCount, ano, pct, das, reserva, livre, fillPct,
      teto: TETO, metaMes: META_MES,
    };
  }

  function insights(s) {
    const list = [];
    if (s.das > 0)
      list.push({ icon: "%", title: "Separe o imposto primeiro", body: `Deste mês, guarde ${fmt(s.das)} para o DAS. Separar antes de gastar evita susto no boleto.` });
    if (s.pct >= 80)
      list.push({ icon: "!", title: "Perto do limite MEI", body: `Você já usou ${s.pct.toFixed(0)}% do teto anual de ${fmt(s.teto)}. Hora de planejar a transição para ME.` });
    else
      list.push({ icon: "✓", title: "Limite anual sob controle", body: `Você usou ${s.pct.toFixed(0)}% do teto de ${fmt(s.teto)}. No ritmo atual, dá para crescer com folga.` });
    if (s.lucro > 0 && s.recebeu > 0)
      list.push({ icon: "↗", title: "Seu lucro real", body: `Sobrou ${fmt(s.lucro)} este mês — ${Math.round((s.lucro / s.recebeu) * 100)}% do que entrou virou lucro de verdade.` });
    if (s.gastou === 0)
      list.push({ icon: "?", title: "Nenhum gasto registrado", body: "Registre também o que sai (material, luz, transporte) para ver seu lucro real, não só o faturamento." });
    return list;
  }

  const VOICE_SAMPLES = [
    "recebi 180 de um corte e escova",
    "gastei 45 de material hoje",
    "vendi uma encomenda por 260",
    "recebi 150 da cliente e paguei 60 de luz",
  ];

  window.FM = {
    fmt, fmtShort,
    loadTransacoes, loadDashboard, sendMensagem, deleteTransacao,
    buildSummary, insights,
    VOICE_SAMPLES, TETO, DAS, RESERVA,
  };
})();
