import { useState } from "react";
import { api } from "../api.js";
import { Options, SEVERITIES, TYPES, useApi } from "../shared.jsx";

const OPTIONAL = [
  ["source", "Source"],
  ["affectedAsset", "Affected asset"],
  ["sourceIp", "Source IP"],
  ["destinationIp", "Destination IP"],
  ["detectionSource", "Detection source"],
];

// Used to create an incident and to edit one.
export default function IncidentForm({ incident, submitLabel, onSubmit, onCancel }) {
  const assignees = useApi("/assignees");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const body = Object.fromEntries(new FormData(event.currentTarget));
    for (const key of [...OPTIONAL.map(([k]) => k), "assigneeId", "remediationNotes"]) {
      if (key in body) body[key] = body[key].trim() || null;
    }
    try {
      await onSubmit(body);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit}>
      <label>
        Title
        <input name="title" required minLength={3} maxLength={200} defaultValue={incident?.title} />
      </label>
      <label>
        Description
        <textarea name="description" required rows={5} maxLength={10000} defaultValue={incident?.description} />
      </label>
      <div className="grid">
        <label>
          Severity
          <select name="severity" defaultValue={incident?.severity ?? "MEDIUM"}>
            <Options values={SEVERITIES} />
          </select>
        </label>
        <label>
          Type
          <select name="type" defaultValue={incident?.type ?? "SUSPICIOUS_ACTIVITY"}>
            <Options values={TYPES} />
          </select>
        </label>
        {!incident && assignees.data && (
          <label>
            Assignee
            <select name="assigneeId" defaultValue="">
              <option value="">Unassigned</option>
              {assignees.data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        )}
        {OPTIONAL.map(([name, text]) => (
          <label key={name}>
            {text}
            <input name={name} maxLength={200} defaultValue={incident?.[name] ?? ""} />
          </label>
        ))}
      </div>
      {incident && (
        <label>
          Remediation notes
          <textarea name="remediationNotes" rows={4} maxLength={10000} defaultValue={incident.remediationNotes ?? ""} />
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="pager">
        <button disabled={busy}>{submitLabel}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export function NewIncident({ navigate }) {
  return (
    <>
      <h2>New incident</h2>
      <IncidentForm
        submitLabel="Create incident"
        onCancel={() => navigate("/incidents")}
        onSubmit={async (body) => {
          const data = await api("/incidents", { method: "POST", body });
          navigate(`/incidents/${data.incident.id}`);
        }}
      />
    </>
  );
}
