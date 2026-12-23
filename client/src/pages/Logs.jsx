import { useEffect, useState } from "react";
import { useApi, useDebounced, when } from "../shared.jsx";

const level = (p) =>
  p <= 3 ? ["Error", "CRITICAL"] : p === 4 ? ["Warning", "MEDIUM"] : ["Info", "LOW"];

export default function Logs() {
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [live, setLive] = useState(true);
  const term = useDebounced(search);
  const query = new URLSearchParams({
    limit: "200",
    ...(priority && { priority }),
    ...(term && { search: term }),
  });
  const { data, error, reload } = useApi(`/admin/logs?${query}`);

  // Every 5 seconds stays well inside the API rate limit.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [live, reload]);

  return (
    <section className="card">
      <div className="row">
        <h2>System logs</h2>
        <button className="secondary" onClick={() => setLive(!live)}>
          {live ? "Pause" : "Resume"}
        </button>
      </div>
      <div className="filters">
        <input placeholder="Search messages" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Level" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All levels</option>
          <option value="err">Errors only</option>
          <option value="warning">Warnings and errors</option>
          <option value="info">Info and above</option>
        </select>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!data ? (
        !error && <p className="muted">Loading…</p>
      ) : data.entries.length === 0 ? (
        <p className="muted">No matching entries.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Time</th><th>Level</th><th>Source</th><th>Message</th></tr></thead>
            <tbody>
              {data.entries.map((e) => {
                const [name, severity] = level(e.priority);
                return (
                  <tr key={e.id}>
                    <td>{when(e.time)}</td>
                    <td><span className={`badge sev-${severity}`}>{name}</span></td>
                    <td>{e.source}</td>
                    <td className="wrap pre">{e.message}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
