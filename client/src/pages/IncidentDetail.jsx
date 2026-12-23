import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import IncidentForm from "./IncidentForm.jsx";
import {
  Options, STATUSES, Severity, describeActivity, label, reference, useApi, useDebounced, when,
} from "../shared.jsx";

function TechniquePicker({ onPick }) {
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  return (
    <>
      <input
        type="search"
        aria-label="Search MITRE techniques"
        placeholder="Add technique: search by name or ID"
        maxLength={100}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {term.length >= 2 && <Matches term={term} onPick={(id) => { setSearch(""); onPick(id); }} />}
    </>
  );
}

function Matches({ term, onPick }) {
  const { data, error } = useApi(`/techniques?search=${encodeURIComponent(term)}`);
  if (error) return <p className="error">{error}</p>;
  if (!data) return null;
  if (!data.techniques.length) return <p className="muted">No techniques match.</p>;
  return (
    <ul className="matches">
      {data.techniques.map((t) => (
        <li key={t.id}>
          <button type="button" className="secondary" onClick={() => onPick(t.id)}>{t.id} {t.name}</button>
        </li>
      ))}
    </ul>
  );
}

function CommentForm({ onSubmit }) {
  const [content, setContent] = useState("");
  const [kind, setKind] = useState("COMMENT");

  async function handleSubmit(event) {
    event.preventDefault();
    if (await onSubmit({ content, kind })) setContent("");
  }

  return (
    <form onSubmit={handleSubmit} className="stack">
      <textarea aria-label="New comment" required rows={3} maxLength={5000} value={content} onChange={(e) => setContent(e.target.value)} />
      <div className="pager">
        <select aria-label="Comment type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="COMMENT">Comment (everyone)</option>
          <option value="NOTE">Internal note (analysts and admins)</option>
        </select>
        <button>Post</button>
      </div>
    </form>
  );
}

export default function IncidentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, reload } = useApi(`/incidents/${id}`);
  const assignees = useApi(user.role === "VIEWER" ? null : "/assignees");
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState(false);
  const isStaff = user.role !== "VIEWER";

  if (!data) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const incident = data.incident;

  async function act(path, method, body) {
    setActionError("");
    try {
      await api(`/incidents/${id}${path}`, { method, body });
      await reload();
      return true;
    } catch (err) {
      setActionError(err.message);
      return false;
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${reference(incident.referenceNumber)}?`)) return;
    try {
      await api(`/incidents/${id}`, { method: "DELETE" });
      navigate("/incidents");
    } catch (err) {
      setActionError(err.message);
    }
  }

  if (editing) {
    return (
      <>
        <h2>Edit {reference(incident.referenceNumber)}</h2>
        <IncidentForm
          incident={incident}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            await api(`/incidents/${id}`, { method: "PATCH", body });
            await reload();
            setEditing(false);
          }}
        />
      </>
    );
  }

  const details = [
    ["Type", label(incident.type)],
    ["Source", incident.source],
    ["Affected asset", incident.affectedAsset],
    ["Source IP", incident.sourceIp],
    ["Destination IP", incident.destinationIp],
    ["Detection source", incident.detectionSource],
    ["Reporter", incident.reporter.name],
    ["Created", when(incident.createdAt)],
    ["Resolved", incident.resolvedAt && when(incident.resolvedAt)],
  ].filter(([, value]) => value);

  return (
    <>
      <div className="card">
        <div className="row">
          <h2>{reference(incident.referenceNumber)}: {incident.title}</h2>
          <Severity value={incident.severity} />
        </div>
        <div className="pager">
          {isStaff ? (
            <>
              <select aria-label="Status" value={incident.status} onChange={(e) => act("", "PATCH", { status: e.target.value })}>
                <Options values={STATUSES} />
              </select>
              <select aria-label="Assignee" value={incident.assigneeId ?? ""} onChange={(e) => act("", "PATCH", { assigneeId: e.target.value || null })}>
                <option value="">Unassigned</option>
                {incident.assignee && !assignees.data?.users?.some((u) => u.id === incident.assigneeId) && (
                  <option value={incident.assigneeId}>{incident.assignee.name}</option>
                )}
                {assignees.data?.users?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <button className="secondary" onClick={() => setEditing(true)}>Edit</button>
            </>
          ) : (
            <span>{label(incident.status)} · {incident.assignee?.name ?? "Unassigned"}</span>
          )}
          <button className="secondary" aria-pressed={incident.bookmarked} onClick={() => act("/bookmark", incident.bookmarked ? "DELETE" : "PUT")}>
            {incident.bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
          {user.role === "ADMIN" && <button className="danger" onClick={remove}>Delete</button>}
        </div>
        {(actionError || error) && <p className="error" role="alert">{actionError || error}</p>}
        <p className="pre">{incident.description}</p>
        <dl>
          {details.map(([name, value]) => (
            <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {incident.remediationNotes && (
          <>
            <h3>Remediation notes</h3>
            <p className="pre">{incident.remediationNotes}</p>
          </>
        )}
      </div>

      <div className="card">
        <h3>MITRE ATT&amp;CK</h3>
        {incident.techniques.length === 0 && <p className="muted">No techniques linked.</p>}
        {incident.techniques.map((t) => (
          <div className="row" key={t.id}>
            <span><a href={t.url} target="_blank" rel="noreferrer">{t.id}</a> {t.name}</span>
            {isStaff && <button className="secondary" onClick={() => act(`/techniques/${t.id}`, "DELETE")}>Remove</button>}
          </div>
        ))}
        {isStaff && <TechniquePicker onPick={(techniqueId) => act("/techniques", "POST", { techniqueId })} />}
      </div>

      <div className="card">
        <h3>Comments</h3>
        {incident.comments.length === 0 && <p className="muted">No comments yet.</p>}
        {incident.comments.map((c) => (
          <article key={c.id} className={c.kind === "NOTE" ? "note" : ""}>
            <p className="muted">{c.author.name} · {when(c.createdAt)}{c.kind === "NOTE" && " · Internal note"}</p>
            <p className="pre">{c.content}</p>
          </article>
        ))}
        {isStaff && <CommentForm onSubmit={(body) => act("/comments", "POST", body)} />}
      </div>

      {incident.activityLogs && (
        <div className="card">
          <h3>Activity</h3>
          {incident.activityLogs.map((entry) => (
            <p key={entry.id}>
              <span className="muted">{when(entry.createdAt)} · {entry.user?.name ?? "Deleted user"}</span>{" "}
              {describeActivity(entry)}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
