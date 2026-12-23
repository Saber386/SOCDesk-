import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

const ROLES = ["ADMIN", "ANALYST", "VIEWER"];

export default function Users() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({ search: "", role: "", isActive: "", page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const latest = useRef(0);

  // Wait for typing to stop: the API allows only 100 requests per 15 minutes.
  useEffect(() => {
    const timer = setTimeout(() => {
      const term = search.trim();
      setQuery((q) => (q.search === term ? q : { ...q, search: term, page: 1 }));
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const request = ++latest.current;
    const params = new URLSearchParams(
      Object.entries(query).filter(([, value]) => value !== "")
    );
    try {
      const data = await api(`/admin/users?${params}`);
      if (request === latest.current) setResult(data);
    } catch (err) {
      if (request === latest.current) setError(err.message);
    }
  }, [query]);

  useEffect(() => {
    setError("");
    load();
  }, [load]);

  async function update(id, path, body) {
    setError("");
    setBusyId(id);
    try {
      await api(`/admin/users/${id}/${path}`, { method: "PATCH", body });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  }

  const filter = (key) => ({
    value: query[key],
    onChange: (e) => setQuery({ ...query, [key]: e.target.value, page: 1 }),
  });

  const pages = result?.pagination.totalPages || 1;

  return (
    <section className="card">
      <h2>Users</h2>
      <div className="filters">
        <input
          type="search"
          placeholder="Search name or email"
          aria-label="Search users"
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Filter by role" {...filter("role")}>
          <option value="">All roles</option>
          {ROLES.map((role) => <option key={role}>{role}</option>)}
        </select>
        <select aria-label="Filter by status" {...filter("isActive")}>
          <option value="">Any status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {!result ? (
        !error && <p className="muted">Loading…</p>
      ) : result.users.length === 0 ? (
        <p className="muted">No users match.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {result.users.map((u) => {
                const locked = u.id === me.id || busyId === u.id;
                return (
                  <tr key={u.id}>
                    <td>{u.name}{u.id === me.id && <span className="muted"> (you)</span>}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        disabled={locked}
                        onChange={(e) => update(u.id, "role", { role: e.target.value })}
                      >
                        {ROLES.map((role) => <option key={role}>{role}</option>)}
                      </select>
                    </td>
                    <td>{u.isActive ? "Active" : "Inactive"}</td>
                    <td>
                      <button
                        className="secondary"
                        disabled={locked}
                        onClick={() => update(u.id, "status", { isActive: !u.isActive })}
                      >
                        {u.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="pager">
        <button
          className="secondary"
          disabled={query.page <= 1}
          onClick={() => setQuery({ ...query, page: query.page - 1 })}
        >
          Previous
        </button>
        <span className="muted">Page {query.page} of {pages}</span>
        <button
          className="secondary"
          disabled={query.page >= pages}
          onClick={() => setQuery({ ...query, page: query.page + 1 })}
        >
          Next
        </button>
      </div>
    </section>
  );
}
