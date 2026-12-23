import { Link } from "react-router-dom";
import { SEVERITIES, STATUSES, TYPES, label, useApi } from "../shared.jsx";

function Breakdown({ title, keys, counts, param }) {
  const max = Math.max(1, ...Object.values(counts));
  return (
    <div className="card">
      <h3>{title}</h3>
      {keys.map((key) => (
        <Link key={key} className="bar" to={`/incidents?${param}=${key}`}>
          <span>{label(key)}</span>
          <span className="track">
            <span className={`fill sev-${key}`} style={{ width: `${((counts[key] ?? 0) / max) * 100}%` }} />
          </span>
          <span>{counts[key] ?? 0}</span>
        </Link>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { data, error } = useApi("/dashboard/stats");
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const total = Object.values(data.byStatus).reduce((a, b) => a + b, 0);
  const unresolved = total - (data.byStatus.RESOLVED ?? 0);
  const tiles = [
    ["Total incidents", total, ""],
    ["Unresolved", unresolved, ""],
    ["Assigned to me", data.assignedToMe, "?assignee=me"],
    ["Unassigned", data.unassigned, "?assignee=none"],
  ];

  return (
    <>
      <div className="grid tiles">
        {tiles.map(([name, value, query]) => (
          <Link key={name} className="card tile" to={`/incidents${query}`}>
            <span className="muted">{name}</span>
            <strong>{value}</strong>
          </Link>
        ))}
      </div>
      <div className="grid">
        <Breakdown title="By status" keys={STATUSES} counts={data.byStatus} param="status" />
        <Breakdown title="Unresolved by severity" keys={SEVERITIES} counts={data.openBySeverity} param="severity" />
        <Breakdown title="By type" keys={TYPES} counts={data.byType} param="type" />
      </div>
    </>
  );
}
