import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { DemoBadge } from "../components/DemoBadge";
import type { DemoAccountInfo } from "../types";

export function LoginPage() {
  const { user, login, register, logout } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountInfo[]>([]);

  useEffect(() => {
    apiFetch<DemoAccountInfo[]>("/api/auth/demo-accounts")
      .then(setDemoAccounts)
      .catch(() => setDemoAccounts([]));
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(account: DemoAccountInfo) {
    setError(null);
    setSubmitting(true);
    try {
      await login(account.email, account.password);
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-grid two-col-desktop">
      <section className="card">
        {user ? (
          <div className="stack-md">
            <div className="card-header-inline">
              <h2>Signed-in Session</h2>
              {user.is_demo && <DemoBadge label="FAKE DEMO ACCOUNT" />}
            </div>
            <p className="muted">
              You are currently logged in as <strong>{user.name}</strong> ({user.email}) with role{" "}
              <span className={`badge ${user.role === "verifier" ? "badge-verifier" : "badge-student"}`}>
                {user.role}
              </span>.
            </p>
            <div className="action-row">
              <button type="button" className="btn btn-primary" onClick={() => navigate("/")}>
                Return to Overview
              </button>
              <button type="button" className="btn btn-secondary" onClick={logout}>
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="tab-switch" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={mode === "login" ? "tab-btn active" : "tab-btn"}
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
              >
                Student / Verifier Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={mode === "register" ? "tab-btn active" : "tab-btn"}
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
              >
                Create Student Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="stack-md">
              {mode === "register" && (
                <label className="field">
                  <span>Full name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g. Jordan Rivera"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}

              <label className="field">
                <span>Campus email</span>
                <input
                  type="email"
                  required
                  placeholder="student@campus.example"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {error && (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              )}

              <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
                {submitting
                  ? "Signing in..."
                  : mode === "login"
                  ? "Sign in to Campus Log"
                  : "Register Student Account"}
              </button>
            </form>
          </>
        )}
      </section>

      <section className="card demo-panel">
        <div className="card-header-inline">
          <div className="title-with-icon">
            <Sparkles size={18} />
            <h2>Fake Demo Accounts</h2>
          </div>
          <DemoBadge label="FAKE / DEMO DATA" />
        </div>
        <p className="muted">
          Use these clearly labelled fake demo accounts to test both student and verifier workflows immediately:
        </p>

        <div className="stack-sm">
          {demoAccounts.map((acc) => (
            <div key={acc.email} className="demo-account-card">
              <div className="demo-account-top">
                <div>
                  <strong>{acc.label}</strong>
                  <div className="muted small-text">{acc.note}</div>
                </div>
                <span className={`badge ${acc.role === "verifier" ? "badge-verifier" : "badge-student"}`}>
                  {acc.role === "verifier" ? <ShieldCheck size={12} /> : <UserCheck size={12} />}
                  {acc.role}
                </span>
              </div>
              <div className="demo-creds">
                <code>{acc.email}</code>
                <code>{acc.password}</code>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-full"
                disabled={submitting}
                onClick={() => handleDemoLogin(acc)}
              >
                One-Click Demo Login ({acc.role})
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
