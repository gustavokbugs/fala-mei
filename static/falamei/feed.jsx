// ── Fala MEI · feed de movimentações + assistente proativo ──

function txTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function txDayLabel(iso) {
  const d = new Date(iso), now = new Date();
  const strip = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((strip(now) - strip(d)) / 86400000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function TxCard({ tx, onDelete }) {
  return (
    <div className={"tx " + tx.tipo}>
      <div className="tx-badge">{tx.tipo === "receita" ? "+" : "−"}</div>
      <div className="tx-info">
        <p className="desc">{tx.descricao}</p>
        <p className="meta">{tx.categoria} · {txTime(tx.quando)}</p>
      </div>
      <div className="tx-val">{tx.tipo === "receita" ? "+" : "−"} {FM.fmt(tx.valor)}</div>
      <button className="tx-del" onClick={() => onDelete(tx.id)} aria-label="Apagar registro" title="Apagar">×</button>
    </div>
  );
}

function Feed({ txs, onDelete }) {
  const sorted = [...txs].sort((a, b) => new Date(b.quando) - new Date(a.quando)).slice(0, 14);
  if (!sorted.length) {
    return <div className="feed-empty">Nenhum registro ainda. Conte sua primeira venda no campo acima.</div>;
  }
  let lastDay = null;
  const rows = [];
  for (const tx of sorted) {
    const day = txDayLabel(tx.quando);
    if (day !== lastDay) {
      rows.push(<p className="feed-day" key={"d-" + day}>{day}</p>);
      lastDay = day;
    }
    rows.push(<TxCard tx={tx} onDelete={onDelete} key={tx.id} />);
  }
  return <div className="feed">{rows}</div>;
}

function Assistant({ summary }) {
  const list = FM.insights(summary);
  const [i, setI] = React.useState(0);
  const idx = ((i % list.length) + list.length) % list.length;
  const item = list[idx];
  return (
    <div className="assistant" data-comment-anchor="assistente">
      <div className="assistant-icon">{item.icon}</div>
      <div className="assistant-body" key={idx}>
        <p className="a-title">{item.title}</p>
        <p>{item.body}</p>
      </div>
      {list.length > 1 && (
        <div className="assistant-nav">
          <button onClick={() => setI(i - 1)} aria-label="Dica anterior">‹</button>
          <button onClick={() => setI(i + 1)} aria-label="Próxima dica">›</button>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { Feed, TxCard, Assistant });
