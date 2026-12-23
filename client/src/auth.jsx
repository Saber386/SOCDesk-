import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api.js";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [error, setError] = useState("");

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setError("");
  }, []);

  const loadUser = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api("/auth/me");
      setUser(data.user);
    } catch (err) {
      if (err.status !== 401) setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.addEventListener("socdesk:unauthorized", logout);
    if (getToken()) loadUser();
    return () => window.removeEventListener("socdesk:unauthorized", logout);
  }, [loadUser, logout]);

  async function authenticate(path, body) {
    const data = await api(path, { method: "POST", body });
    setToken(data.token);
    setUser(data.user);
  }

  const value = { user, setUser, loading, error, retry: loadUser, logout, authenticate };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
