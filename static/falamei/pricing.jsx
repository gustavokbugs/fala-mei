// ── Fala MEI · precificação ao vivo (drawer) ──

const PRICING_FIELDS = [
  ["materiais", "Materiais / insumos (R$)"],
  ["energia", "Energia, gás ou água (R$)"],
  ["embalagem", "Embalagem (R$)"],
  ["deslocamento", "Deslocamento (R$)"],
  ["horas", "Horas de produção"],
  ["valor_hora", "Quanto vale sua hora (R$)"],
];

const COST_COLORS = {
  materiais: "#4FD992",
  energia: "#EFBF3C",
  embalagem: "#FF8A6B",
  deslocamento: "#7FB5E8",
  mao_de_obra: "#15241D",
};

function PricingDrawer({ open, onClose }) {
  const [f, setF] = React.useState({
    nome: "Bolo de dois andares",
    materiais: 38, energia: 6, embalagem: 9, deslocamento: 12,
    horas: 3, valor_hora: 25, margem: 25,
  });
  if (!open) return null;

  const num = (k) => Number(f[k]) || 0;
  const maoDeObra = num("horas") * num("valor_hora");
  const custo = num("materiais") + num("energia") + num("embalagem") + num("deslocamento") + maoDeObra;
  const justo = custo * (1 + num("margem") / 100);
  const ideal = justo * 1.15;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const parts = [
    ["materiais", "Materiais", num("materiais")],
    ["energia", "Energia", num("energia")],
    ["embalagem", "Embalagem", num("embalagem")],
    ["deslocamento", "Deslocamento", num("deslocamento")],
    ["mao_de_obra", "Sua mão de obra", maoDeObra],
  ].filter((p) => p[2] > 0);

  return (
    <>
      <div className="backdrop" onClick={onClose}></div>
      <aside className="drawer" data-screen-label="Calcular preço">
        <div className="drawer-head">
          <div>
            <h2>Calcular preço</h2>
            <p>Mexa nos números — o preço se atualiza sozinho.</p>
          </div>
          <button className="btn-close" onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        <div className="pform">
          <label className="full">Produto ou serviço
            <input type="text" value={f.nome} onChange={set("nome")} placeholder="Ex: Bolo de dois andares" />
          </label>
          {PRICING_FIELDS.map(([k, lbl]) => (
            <label key={k}>{lbl}
              <input type="number" min="0" step="0.5" value={f[k]} onChange={set(k)} />
            </label>
          ))}
          <label className="full">Margem de lucro desejada — {num("margem")}%
            <input type="range" min="0" max="120" step="5" value={f.margem} onChange={set("margem")} />
          </label>
        </div>

        {custo > 0 && (
          <>
            <div className="costbar">
              {parts.map(([k, , v]) => (
                <i key={k} style={{ flexGrow: v, background: COST_COLORS[k] }}></i>
              ))}
            </div>
            <div className="costkey">
              {parts.map(([k, lbl, v]) => (
                <span key={k}><i className="dot" style={{ background: COST_COLORS[k] }}></i>{lbl} <b>{FM.fmt(v)}</b></span>
              ))}
            </div>
          </>
        )}

        <div className="prices">
          <div className="price-row">
            <div>
              <p className="p-lbl">Preço mínimo</p>
              <p className="p-exp">Abaixo disso, você paga para trabalhar.</p>
            </div>
            <div className="p-val"><Money value={custo} /></div>
          </div>
          <div className="price-row">
            <div>
              <p className="p-lbl">Preço justo</p>
              <p className="p-exp">Cobre custos e garante sua margem de {num("margem")}%.</p>
            </div>
            <div className="p-val"><Money value={justo} /></div>
          </div>
          <div className="price-row star">
            <div>
              <p className="p-lbl">Preço ideal ★</p>
              <p className="p-exp">Recomendado para crescer com segurança.</p>
            </div>
            <div className="p-val"><Money value={ideal} /></div>
          </div>
        </div>
      </aside>
    </>
  );
}

Object.assign(window, { PricingDrawer });
