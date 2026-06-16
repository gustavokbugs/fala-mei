// ── Fala MEI · app principal (conectado ao backend Flask) ──

const TWEAK_DEFAULTS = {
  theme: "noite",
  accent: "#D6F25B",
  animations: true,
  radius: 24,
};

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [txs, setTxs] = React.useState([]);
  const [summary, setSummary] = React.useState({
    recebeu: 0, gastou: 0, lucro: 0,
    hojeNet: 0, hojeCount: 0, ano: 0, pct: 0,
    das: 0, reserva: 0, livre: 0, fillPct: 4,
    teto: 81000, metaMes: 6750,
  });
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [toast, setToast] = React.useState(null);
  const [bumpKey, setBumpKey] = React.useState(0);
  const [pricingOpen, setPricingOpen] = React.useState(false);
  const sendRef = React.useRef(null);
  const toastTimer = React.useRef(null);

  // Aplica tweaks no documento
  React.useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = t.theme;
    root.dataset.anim = t.animations ? "on" : "off";
    root.style.setProperty("--accent", t.accent);
    root.style.setProperty("--r", t.radius + "px");
  }, [t.theme, t.accent, t.animations, t.radius]);

  // Carrega dados iniciais
  React.useEffect(() => {
    async function init() {
      const [txList, dash] = await Promise.all([
        FM.loadTransacoes(),
        FM.loadDashboard(),
      ]);
      setTxs(txList);
      if (dash) setSummary(FM.buildSummary(dash, txList));
    }
    init();
  }, []);

  function showToast(node) {
    clearTimeout(toastTimer.current);
    setToast({ node, leaving: false });
    toastTimer.current = setTimeout(() => {
      setToast((cur) => cur && { ...cur, leaving: true });
      toastTimer.current = setTimeout(() => setToast(null), 320);
    }, 4200);
  }

  async function register(raw) {
    setBusy(true);
    try {
      const result = await FM.sendMensagem(raw);
      if (!result.success) {
        showToast(<p className="t-title">{result.error || "Não entendi. Tente algo como \"recebi 150 de um corte\"."}</p>);
        return;
      }

      const data = result.data;
      const interp = data.interpretacao;

      // Reload transactions and dashboard
      const [txList, dash] = await Promise.all([FM.loadTransacoes(), FM.loadDashboard()]);
      setTxs(txList);
      if (dash) setSummary(FM.buildSummary(dash, txList));
      setBumpKey((k) => k + 1);

      // Show toast
      const registered = data.transacoes_registradas || [];
      const single = data.transacao_id;

      if (registered.length > 0) {
        const receitas = registered.filter((r) => r.tipo === "receita");
        const totalR = receitas.reduce((a, b) => a + b.valor, 0);
        if (totalR > 0) burstCoins(sendRef.current, 9);
        if (receitas.length) {
          const env = data.envelopes_receitas?.[0] || {};
          showToast(
            <>
              <p className="t-title">Registrado! <em>+{FM.fmt(totalR)}</em>{registered.length > 1 ? ` em ${registered.length} movimentações` : ` — ${receitas[0].descricao}`}</p>
              {env.das != null && <p className="t-sub">Caixinha → {FM.fmt(env.das)} imposto · {FM.fmt(env.reserva)} reserva · {FM.fmt(env.disponivel)} livre</p>}
            </>
          );
        } else {
          const totalD = registered.reduce((a, b) => a + b.valor, 0);
          showToast(<p className="t-title">Anotado: <em>−{FM.fmt(totalD)}</em> — {registered[0].descricao}</p>);
        }
      } else if (single) {
        if (interp.tipo === "receita") {
          const valor = interp.valor;
          burstCoins(sendRef.current, 9);
          const env = data.envelopes || {};
          showToast(
            <>
              <p className="t-title">Registrado! <em>+{FM.fmt(valor)}</em> — {interp.descricao}</p>
              {env.das != null && <p className="t-sub">Caixinha → {FM.fmt(env.das)} imposto · {FM.fmt(env.reserva)} reserva · {FM.fmt(env.disponivel)} livre</p>}
            </>
          );
        } else {
          showToast(<p className="t-title">Anotado: <em>−{FM.fmt(interp.valor)}</em> — {interp.descricao}</p>);
        }
      } else {
        showToast(<p className="t-title">Não entendi. Tente algo como <em>"recebi 150 de um corte"</em>.</p>);
      }
    } catch (e) {
      showToast(<p className="t-title">Erro ao conectar com o servidor. Tente novamente.</p>);
    } finally {
      setBusy(false);
    }
  }

  function send() {
    const raw = text.trim();
    if (!raw || busy) return;
    setText("");
    register(raw);
  }

  function onVoice(transcript) {
    setText(transcript);
  }

  async function onDelete(id) {
    const ok = await FM.deleteTransacao(id);
    if (ok.success) {
      const [txList, dash] = await Promise.all([FM.loadTransacoes(), FM.loadDashboard()]);
      setTxs(txList);
      if (dash) setSummary(FM.buildSummary(dash, txList));
    }
  }

  const heroPos = summary.hojeNet >= 0;

  return (
    <div className="shell">
      <header className="top">
        <div className="logo">
          <div className="logo-mark">F!</div>
          <div>
            <h1>Fala MEI</h1>
            <small>Seu negócio, na sua língua</small>
          </div>
        </div>
        <div className="top-actions">
          <button className="btn-ghost" onClick={() => setPricingOpen(true)}>Calcular preço</button>
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">{summary.hojeCount > 0 ? `Hoje · ${summary.hojeCount} ${summary.hojeCount === 1 ? "registro" : "registros"}` : "Hoje"}</p>
        <h2 className={"big " + (heroPos ? "pos" : "neg")}>
          <Money value={Math.abs(summary.hojeNet)} prefix={heroPos ? "+" : "−"} />
        </h2>
        <p className="sub">é quanto seu dia rendeu até agora. Conte a próxima venda aí embaixo.</p>
      </section>

      <section className="magic docked">
        <div className="magic-field">
          <input
            type="text"
            value={text}
            disabled={busy}
            placeholder='Fale com seu negócio: "recebi 150 de um corte hoje"'
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") send(); }}
          />
          <MicButton onResult={onVoice} onInterim={setText} disabled={busy} />
          <button ref={sendRef} className="btn-send" onClick={send} disabled={!text.trim() || busy}>
            {busy ? "..." : "Registrar"}
          </button>
        </div>
      </section>

      <div className="chips">
        {["recebi 180 de um corte", "gastei 45 de material", "vendi 2 bolos por 160", "recebi 150 e paguei 60 de luz"].map((c) => (
          <button className="chip" key={c} onClick={() => { setText(""); register(c); }}>"{c}"</button>
        ))}
      </div>

      <div className="grid-main">
        <div className="col">
          <Assistant summary={summary} />
          <section className="card">
            <div className="card-head">
              <h3>Diário do negócio</h3>
              <p className="hint">tudo que entrou e saiu</p>
            </div>
            <Feed txs={txs} onDelete={onDelete} />
          </section>
        </div>

        <div className="col">
          <section className="card">
            <div className="card-head">
              <h3>Caixinha do mês</h3>
              <p className="hint">como dividir o que entrou</p>
            </div>
            <div className="pots">
              <Pot label="Imposto" sub="DAS · 6%" value={summary.das} fill={summary.fillPct} color="var(--gold)" bump={bumpKey} />
              <Pot label="Reserva" sub="emergência · 10%" value={summary.reserva} fill={summary.fillPct} color="var(--mint)" bump={bumpKey} />
              <Pot label="Pode gastar" sub="seu dinheiro · 84%" value={summary.livre} fill={summary.fillPct} color="var(--accent)" bump={bumpKey} />
            </div>
          </section>

          <section className="card">
            <div className="card-head" style={{ marginBottom: 14 }}>
              <h3>O mês em números</h3>
            </div>
            <div className="stats">
              <div className="stat pos"><p className="lbl">Recebeu</p><p className="val"><Money value={summary.recebeu} /></p></div>
              <div className="stat neg"><p className="lbl">Gastou</p><p className="val"><Money value={summary.gastou} /></p></div>
              <div className="stat"><p className="lbl">Lucro real</p><p className="val"><Money value={summary.lucro} /></p></div>
            </div>
          </section>

          <section className="card">
            <Thermometer ano={summary.ano} pct={summary.pct} teto={summary.teto} />
          </section>
        </div>
      </div>

      {toast && (
        <div className={"toast" + (toast.leaving ? " leaving" : "")}>{toast.node}</div>
      )}

      <PricingDrawer open={pricingOpen} onClose={() => setPricingOpen(false)} />

      <TweaksPanel>
        <TweakSection label="Tema" />
        <TweakRadio label="Modo" value={t.theme} options={["noite", "dia"]} onChange={(v) => setTweak("theme", v)} />
        <TweakColor label="Cor de destaque" value={t.accent} options={["#D6F25B", "#4FD992", "#EFBF3C", "#FF8A6B"]} onChange={(v) => setTweak("accent", v)} />
        <TweakSection label="Sensação" />
        <TweakSlider label="Arredondamento" value={t.radius} min={8} max={36} unit="px" onChange={(v) => setTweak("radius", v)} />
        <TweakToggle label="Animações" value={t.animations} onChange={(v) => setTweak("animations", v)} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
