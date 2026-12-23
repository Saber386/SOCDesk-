import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";

export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
export const STATUSES = ["OPEN", "INVESTIGATING", "CONTAINED", "RESOLVED"];
export const TYPES = [
  "PHISHING", "MALWARE", "DDOS", "BRUTE_FORCE", "SUSPICIOUS_ACTIVITY",
  "DATA_EXFILTRATION", "INSIDER_THREAT", "OTHER",
];

export const label = (value) =>
  value === "DDOS" ? "DDoS" : value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");
export const reference = (n) => `INC-${String(n).padStart(4, "0")}`;
export const when = (iso) => new Date(iso).toLocaleString();

export const Severity = ({ value }) => (
  <span className={`badge sev-${value}`}>{label(value)}</span>
);

export const Options = ({ values }) =>
  values.map((v) => <option key={v} value={v}>{label(v)}</option>);

// Loads an API path and ignores responses that arrive out of order.
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: "" });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!path) return;
    const request = ++latest.current;
    try {
      const data = await api(path);
      if (request === latest.current) setState({ data, error: "" });
    } catch (err) {
      if (request === latest.current) setState((s) => ({ ...s, error: err.message }));
    }
  }, [path]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { ...state, reload };
}

export function useDebounced(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export const Pager = ({ page, pages, onChange }) => (
  <div className="pager">
    <button className="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
      Previous
    </button>
    <span className="muted">Page {page} of {pages || 1}</span>
    <button className="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
      Next
    </button>
  </div>
);

export const describeActivity = ({ action, details }) => {
  const extra =
    action === "INCIDENT_STATUS_CHANGED" ? `: ${label(details.from)} → ${label(details.to)}`
    : action === "INCIDENT_UPDATED" ? `: ${details.fields.join(", ")}`
    : details?.techniqueId ? `: ${details.techniqueId}`
    : details?.targetEmail ? `: ${details.targetEmail}`
    : "";
  return label(action) + extra;
};
