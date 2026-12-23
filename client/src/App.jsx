import { NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import Profile from "./pages/Profile.jsx";
import Users from "./pages/Users.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Incidents from "./pages/Incidents.jsx";
import IncidentDetail from "./pages/IncidentDetail.jsx";
import { NewIncident } from "./pages/IncidentForm.jsx";
import Audit from "./pages/Audit.jsx";
import Logs from "./pages/Logs.jsx";

export default function App() {
  const { user, loading, error, retry, logout } = useAuth();
  const navigate = useNavigate();

  if (loading) return <p className="center muted">Loading…</p>;

  if (error) {
    return (
      <div className="center">
        <p className="error">{error}</p>
        <button onClick={retry}>Try again</button>{" "}
        <button className="secondary" onClick={logout}>Sign out</button>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const isAdmin = user.role === "ADMIN";

  return (
    <>
      <header>
        <strong>SOCDesk</strong>
        <nav>
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/incidents">Incidents</NavLink>
          {isAdmin && <NavLink to="/users">Users</NavLink>}
          {isAdmin && <NavLink to="/audit">Audit log</NavLink>}
          {isAdmin && <NavLink to="/logs">System logs</NavLink>}
          <NavLink to="/profile">Profile</NavLink>
        </nav>
        <span className="muted">{user.name}</span>
        <span className="badge">{user.role}</span>
        <button className="secondary" onClick={logout}>Sign out</button>
      </header>
      <main>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/incidents" element={<Incidents />} />
          {user.role !== "VIEWER" && (
            <Route path="/incidents/new" element={<NewIncident navigate={navigate} />} />
          )}
          <Route path="/incidents/:id" element={<IncidentDetail />} />
          {isAdmin && <Route path="/audit" element={<Audit />} />}
          {isAdmin && <Route path="/logs" element={<Logs />} />}
          <Route path="/profile" element={<Profile />} />
          {isAdmin && <Route path="/users" element={<Users />} />}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </>
  );
}
