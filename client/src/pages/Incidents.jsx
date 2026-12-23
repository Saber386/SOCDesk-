import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import {
  Options, Pager, SEVERITIES, STATUSES, Severity, TYPES, label, reference,
  useApi, useDebounced, when,
} from "../shared.jsx";

export default function Incidents() {
  const { user } = useAuth();
  // Filters live in the URL, so reload and back keep them.
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const term = useDebounced(search.trim());

  const set = (key, value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    }, { replace: true });

  useEffect(() => {
    if (term !== (params.get("search") ?? "")) set("search", term);
  }, [term]);

  const { data, error } = useApi(`/incidents?${params}`);

  const filter = (key, name, values) => (
    <select aria-label={name} value={params.get(key) ?? ""} onChange={(e) => set(key, e.target.value)}>
      <option value="">{name}</option>
      <Options values={values} />
    </select>
  );

  return (
    <section className="card">
      <div className="row">
        <h2>Incidents</h2>
        {user.role !== "VIEWER" && <Link className="button" to="/incidents/new">New incident</Link>}
      </div>

      <div className="filters">
        <input
          type="search"
          aria-label="Search incidents"
          placeholder="Search title, asset, IP or INC number"
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {filter("status", "Any status", STATUSES)}
        {filter("severity", "Any severity", SEVERITIES)}
        {filter("type", "Any type", TYPES)}
        <select aria-label="Assignee" value={params.get("assignee") ?? ""} onChange={(e) => set("assignee", e.target.value)}>
          <option value="">Any assignee</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
        </select>
        <label className="check">
          <input
            type="checkbox"
            checked={params.get("bookmarked") === "true"}
            onChange={(e) => set("bookmarked", e.target.checked ? "true" : "")}
          />
          Bookmarked
        </label>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {!data ? (
        !error && <p className="muted">Loading…</p>
      ) : data.incidents.length === 0 ? (
        <p className="muted">No incidents match.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>ID</th><th>Title</th><th>Severity</th><th>Status</th><th>Type</th><th>Assignee</th><th>Created</th></tr>
            </thead>
            <tbody>
              {data.incidents.map((i) => (
                <tr key={i.id}>
                  <td>{reference(i.referenceNumber)}</td>
                  <td className="wrap"><Link to={`/incidents/${i.id}`}>{i.title}</Link></td>
                  <td><Severity value={i.severity} /></td>
                  <td>{label(i.status)}</td>
                  <td>{label(i.type)}</td>
                  <td>{i.assignee?.name ?? <span className="muted">Unassigned</span>}</td>
                  <td>{when(i.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <Pager
          page={data.pagination.page}
          pages={data.pagination.totalPages}
          onChange={(p) => set("page", String(p))}
        />
      )}
    </section>
  );
}
