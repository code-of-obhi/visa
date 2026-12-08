import React, { useEffect, useState } from "react";

export default function LoginGate({ children }) {
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function check() {
    setError("");
    try {
      const response = await fetch("/api/session", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const session = await response.json();
      setState(session.signedIn ? "in" : "out");
    } catch {
      setState("offline");
      setError("Could not reach the server. Check that the server and MongoDB are running.");
    }
  }

  useEffect(() => {
    check();
    window.addEventListener("focus", check);
    function expired() { setState("out"); setError("Your session expired. Please log in again."); }
    window.addEventListener("visa-session-expired", expired);
    return () => {
      window.removeEventListener("focus", check);
      window.removeEventListener("visa-session-expired", expired);
    };
  }, []);

  async function login(event) {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Login failed.");
      }
      setState("in");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed. Please try again.");
      setState("out");
      location.hash = "home";
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (state === "loading") return <main>Loading…</main>;
  if (state === "offline") return <main><p role="alert">{error}</p><button onClick={check}>Retry</button></main>;
  if (state === "in") return <>
    {React.cloneElement(children, { logoutButton:
      <button type="button" disabled={busy} onClick={logout}>Logout</button>
    })}
    {error && <p role="alert">{error}</p>}
  </>;

  return <main style={{ maxWidth: 430, margin: "10vh auto" }}>
    <section>
      <strong>Computer Corner</strong>
      <h1>Admin login</h1>
      <form onSubmit={login} style={{ display: "grid", gap: 16 }}>
        <label>Username<input name="username" autoComplete="username" required autoFocus /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Logging in…" : "Login"}</button>
      </form>
    </section>
  </main>;
}
