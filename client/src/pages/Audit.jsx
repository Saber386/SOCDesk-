import { useState } from "react";
import { Link } from "react-router-dom";
import { Pager, describeActivity, reference, useApi, when } from "../shared.jsx";

export default function Audit() {
  const [page, setPage] = useState(1);
  const { data, error } = useApi(`/audit?page=${page}`);

  return (
    <section className="card">
      <h2>Audit log</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {!data ? (
        !error && <p className="muted">Loading…</p>
      ) : (
        <>
          <div className="scroll">
            <table>
              <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Incident</th></tr></thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id}>
                    <td>{when(e.createdAt)}</td>
                    <td>{e.user?.name ?? "Deleted user"}</td>
                    <td className="wrap">{describeActivity(e)}</td>
                    <td>
                      {!e.incident ? "" : e.incident.deletedAt ? (
                        <span className="muted">{reference(e.incident.referenceNumber)} (deleted)</span>
                      ) : (
                        <Link to={`/incidents/${e.incident.id}`}>{reference(e.incident.referenceNumber)}</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} pages={data.pagination.totalPages} onChange={setPage} />
        </>
      )}
    </section>
  );
}
