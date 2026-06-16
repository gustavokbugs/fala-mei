// ── Fala MEI · componentes de UI ──
const { useState, useEffect, useRef } = React;

// Número animado (count-up suave)
// Usa setInterval em vez de RAF para compatibilidade com React 18 createRoot (concurrent mode)
function useCountUp(value, ms = 900) {
  const [shown, setShown] = useState(value);
  const ref = useRef(value);
  useEffect(() => {
    const from = ref.current, to = value;
    if (from === to) return;
    ref.current = to;
    if (document.documentElement.dataset.anim === "off") { setShown(to); return; }
    const t0 = performance.now();
    const id = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(from + (to - from) * e);
      if (p >= 1) clearInterval(id);
    }, 16);
    return () => clearInterval(id);
  }, [value, ms]);
  return shown;
}

function Money({ value, prefix = "" }) {
  const v = useCountUp(value);
  return <>{prefix}{FM.fmt(v)}</>;
}

// Pote com líquido animado
function Pot({ label, sub, value, fill, color, bump }) {
  const [bumping, setBumping] = useState(false);
  useEffect(() => {
    if (!bump) return;
    setBumping(true);
    const t = setTimeout(() => setBumping(false), 600);
    return () => clearTimeout(t);
  }, [bump]);
  return (
    <div className={"pot" + (bumping ? " bump" : "")}>
      <div className="pot-jar">
        <div className="pot-liquid" style={{ height: fill + "%", background: color }}>
          <svg className="pot-wave" viewBox="0 0 120 12" preserveAspectRatio="none" style={{ color: color }}>
            <path d="M0 12 Q 15 0 30 6 T 60 6 T 90 6 T 120 6 L 120 12 Z" fill="currentColor"></path>
          </svg>
        </div>
        <div className="pot-amount"><Money value={value}></Money></div>
      </div>
      <p className="pot-label">{label}<small>{sub}</small></p>
    </div>
  );
}

// Termômetro do limite anual MEI
function Thermometer({ ano, pct, teto }) {
  const barPct = Math.min(100, Math.max(0, pct));
  const status = pct >= 100 ? ["hot", "Limite atingido"] : pct >= 90 ? ["hot", "Crítico"] : pct >= 60 ? ["warn", "Atenção"] : ["ok", "Tranquilo"];
  const anoShown = useCountUp(ano);
  return (
    <div>
      <div className="card-head" style={{ marginBottom: 6 }}>
        <h3>Limite anual MEI</h3>
        <span className={"pill " + status[0]}>{status[1]}</span>
      </div>
      <p className="hint" style={{ margin: 0 }}>
        Você faturou <b style={{ color: "var(--ink)" }}>{FM.fmt(anoShown)}</b> dos {FM.fmtShort(teto)} permitidos no ano.
      </p>
      <div className="thermo-track">
        <div className={"thermo-fill" + (barPct >= 90 ? " hot" : "")} style={{ width: barPct + "%" }}></div>
        <div className="thermo-dot" style={{ left: barPct + "%" }}></div>
      </div>
      <div className="thermo-scale">
        <span>R$ 0</span><span>{FM.fmtShort(teto / 2)}</span><span>{FM.fmtShort(teto)}</span>
      </div>
    </div>
  );
}

// Botão de microfone — segure para falar (Web Speech API)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function MicButton({ onResult, onInterim, disabled }) {
  const [state, setState] = useState("idle"); // idle | listening | unsupported
  const recogRef = useRef(null);
  const transcriptRef = useRef("");
  const holdingRef = useRef(false);

  // Verifica suporte uma vez
  const supported = !!SpeechRecognition;

  function startListening() {
    if (!supported || disabled || state === "listening") return;
    holdingRef.current = true;
    transcriptRef.current = "";

    const recog = new SpeechRecognition();
    recog.lang = "pt-BR";
    recog.continuous = true;
    recog.interimResults = true;
    recogRef.current = recog;

    recog.onstart = () => setState("listening");

    recog.onresult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t;
        else interim += t;
      }
      if (final) transcriptRef.current += final;
      // Mostra texto parcial no campo enquanto fala
      if (onInterim) onInterim(transcriptRef.current + interim);
    };

    recog.onerror = (e) => {
      // "aborted" é lançado quando paramos manualmente — ignorar
      if (e.error !== "aborted") console.warn("Speech error:", e.error);
      setState("idle");
    };

    recog.onend = () => {
      setState("idle");
      const result = transcriptRef.current.trim();
      if (result) onResult(result);
    };

    recog.start();
  }

  function stopListening() {
    holdingRef.current = false;
    if (recogRef.current) {
      recogRef.current.stop();
      recogRef.current = null;
    }
  }

  // Limpa ao desmontar
  useEffect(() => () => { recogRef.current?.abort(); }, []);

  if (!supported) {
    return (
      <button type="button" className="btn-mic" disabled
        title="Seu navegador não suporta reconhecimento de voz">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="3" y1="3" x2="21" y2="21" />
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" />
        </svg>
      </button>
    );
  }

  const listening = state === "listening";

  return (
    <button
      type="button"
      className={"btn-mic" + (listening ? " listening" : "")}
      aria-label={listening ? "Solte para registrar" : "Segure para falar"}
      title={listening ? "Solte para registrar" : "Segure para falar"}
      onMouseDown={startListening}
      onMouseUp={stopListening}
      onMouseLeave={stopListening}
      onTouchStart={(e) => { e.preventDefault(); startListening(); }}
      onTouchEnd={(e) => { e.preventDefault(); stopListening(); }}
      onTouchCancel={(e) => { e.preventDefault(); stopListening(); }}
    >
      {listening ? (
        <span className="wavebar"><i></i><i></i><i></i><i></i><i></i></span>
      ) : (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M12 18v3" />
        </svg>
      )}
    </button>
  );
}

// Explosão de moedas a partir de um elemento
function burstCoins(el, n = 8) {
  if (!el || document.documentElement.dataset.anim === "off") return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const c = document.createElement("span");
    c.className = "coin";
    c.style.left = cx + "px";
    c.style.top = cy + "px";
    const ang = Math.PI * (0.9 + Math.random() * 1.2);
    const dist = 60 + Math.random() * 110;
    c.style.setProperty("--dx", Math.cos(ang) * dist + "px");
    c.style.setProperty("--dy", Math.sin(ang) * dist - 40 + "px");
    c.style.animationDelay = (Math.random() * 0.12) + "s";
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1100);
  }
}

// Digitação simulada em um setter
function typeInto(text, setText, done) {
  if (document.documentElement.dataset.anim === "off") { setText(text); done && done(); return; }
  let i = 0;
  const step = () => {
    i = Math.min(text.length, i + 1 + Math.floor(Math.random() * 2));
    setText(text.slice(0, i));
    if (i < text.length) setTimeout(step, 26);
    else done && done();
  };
  step();
}

Object.assign(window, { useCountUp, Money, Pot, Thermometer, MicButton, burstCoins, typeInto });
