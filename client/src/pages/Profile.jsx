import { useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";

function ChangeLogin() {
  const { user, setUser } = useAuth();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { currentPassword, email, newPassword, confirm } = Object.fromEntries(new FormData(form));
    const body = { currentPassword };
    if (email.trim().toLowerCase() !== user.email) body.email = email.trim();
    if (newPassword) body.newPassword = newPassword;

    if (newPassword !== confirm) return setStatus({ ok: false, text: "New passwords do not match." });
    if (!body.email && !body.newPassword) return setStatus({ ok: false, text: "Nothing to change." });

    setStatus(null);
    setBusy(true);
    try {
      const data = await api("/auth/credentials", { method: "PATCH", body });
      setUser(data.user);
      form.reset();
      form.elements.email.value = data.user.email;
      setStatus({ ok: true, text: "Login updated." });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card narrow" onSubmit={handleSubmit}>
      <h2>Change login</h2>
      <label>
        Email
        <input name="email" type="email" required defaultValue={user.email} />
      </label>
      <label>
        New password (leave blank to keep the current one)
        <input name="newPassword" type="password" minLength={10} maxLength={128} autoComplete="new-password" />
      </label>
      <label>
        Confirm new password
        <input name="confirm" type="password" maxLength={128} autoComplete="new-password" />
      </label>
      <label>
        Current password
        <input name="currentPassword" type="password" required maxLength={128} autoComplete="current-password" />
      </label>
      {status && <p className={status.ok ? "success" : "error"} role="status">{status.text}</p>}
      <button disabled={busy}>Update login</button>
    </form>
  );
}

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    name: user.name,
    jobTitle: user.jobTitle ?? "",
    department: user.department ?? "",
  });
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });

  async function handleSubmit(event) {
    event.preventDefault();
    setStatus(null);
    setBusy(true);
    try {
      const data = await api("/auth/profile", {
        method: "PATCH",
        body: {
          name: form.name,
          jobTitle: form.jobTitle.trim() || null,
          department: form.department.trim() || null,
        },
      });
      setUser(data.user);
      setStatus({ ok: true, text: "Profile saved." });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <form className="card narrow" onSubmit={handleSubmit}>
      <h2>Your profile</h2>
      <p className="muted">{user.email}</p>
      <label>
        Name
        <input required minLength={2} maxLength={80} {...field("name")} />
      </label>
      <label>
        Job title
        <input maxLength={100} {...field("jobTitle")} />
      </label>
      <label>
        Department
        <input maxLength={100} {...field("department")} />
      </label>
      {status && <p className={status.ok ? "success" : "error"} role="status">{status.text}</p>}
      <button disabled={busy}>Save</button>
    </form>
    <ChangeLogin />
    </>
  );
}
