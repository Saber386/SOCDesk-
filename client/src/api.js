const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "socdesk.token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export async function api(path, { method = "GET", body } = {}) {
  const token = getToken();
  let response;

  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach the SOCDesk API. Is it running?");
  }

  // The rate limiter replies with plain text, so parsing can fail.
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    // An expired token or disabled account ends the session.
    if (response.status === 401 && token) {
      window.dispatchEvent(new Event("socdesk:unauthorized"));
    }

    const details = payload?.errors?.map((e) => e.message).join(". ");
    const error = new Error(
      details ||
        payload?.message ||
        (response.status === 429
          ? "Too many requests. Try again in a few minutes."
          : `Request failed (${response.status}).`)
    );
    error.status = response.status;
    throw error;
  }

  return payload.data;
}
