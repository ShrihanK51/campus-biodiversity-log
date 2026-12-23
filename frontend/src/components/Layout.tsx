import { BarChart3, BookOpen, Compass, LogIn, LogOut, Map as MapIcon, PlusCircle, ShieldCheck } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { IS_STATIC_DEMO } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { DemoBadge } from "./DemoBadge";

export function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-inner">
          <Link to="/" className="brand-link">
            <span className="brand-icon" aria-hidden="true">
              <Compass size={20} />
            </span>
            <span className="brand-text">
              <strong>Campus Biodiversity Log</strong>
              <small>Field Observations &amp; Species Atlas</small>
            </span>
          </Link>

          <nav className="desktop-nav" aria-label="Main navigation">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Overview
            </NavLink>
            <NavLink to="/map" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Map
            </NavLink>
            <NavLink to="/log" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Log Sighting
            </NavLink>
            <NavLink to="/species" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Species
            </NavLink>
            <NavLink to="/dashboard" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              Dashboard
            </NavLink>
            {user?.role === "verifier" && (
              <NavLink to="/verify" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
                Verifier Queue
              </NavLink>
            )}
          </nav>

          <div className="header-actions">
            {user ? (
              <div className="user-pill">
                <span className="user-pill-name">{user.name}</span>
                <span className={`badge ${user.role === "verifier" ? "badge-verifier" : "badge-student"}`}>
                  {user.role}
                </span>
                {user.is_demo && (
                  <span className="hide-xs">
                    <DemoBadge label="FAKE DEMO USER" />
                  </span>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={logout} title="Sign out">
                  <LogOut size={16} />
                  <span className="hide-xs">Sign out</span>
                </button>
              </div>
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">
                <LogIn size={16} />
                <span>Sign in</span>
              </Link>
            )}
          </div>
        </div>

        <div className="demo-banner" role="status">
          <DemoBadge label={IS_STATIC_DEMO ? "GITHUB PAGES STATIC DEMO" : "DEMO / FAKE DATA NOTICE"} />
          <span>
            {IS_STATIC_DEMO
              ? "Interactive browser demo (changes save in your browser). Full FastAPI + PostgreSQL backend code is in the GitHub repo."
              : "Seeded campus sightings, species, and demo accounts are clearly labelled fictional data for testing."}
          </span>
        </div>
      </header>

      <main className="main-content">
        <Outlet />
      </main>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <NavLink to="/map" className={({ isActive }) => (isActive ? "mobile-nav-item active" : "mobile-nav-item")}>
          <MapIcon size={20} />
          <span>Map</span>
        </NavLink>
        <NavLink to="/log" className={({ isActive }) => (isActive ? "mobile-nav-item active" : "mobile-nav-item")}>
          <PlusCircle size={20} />
          <span>Log</span>
        </NavLink>
        <NavLink to="/species" className={({ isActive }) => (isActive ? "mobile-nav-item active" : "mobile-nav-item")}>
          <BookOpen size={20} />
          <span>Species</span>
        </NavLink>
        <NavLink to="/dashboard" className={({ isActive }) => (isActive ? "mobile-nav-item active" : "mobile-nav-item")}>
          <BarChart3 size={20} />
          <span>Trends</span>
        </NavLink>
        {user?.role === "verifier" ? (
          <NavLink to="/verify" className={({ isActive }) => (isActive ? "mobile-nav-item active" : "mobile-nav-item")}>
            <ShieldCheck size={20} />
            <span>Verify</span>
          </NavLink>
        ) : (
          <NavLink to="/" end className={({ isActive }) => (isActive ? "mobile-nav-item active" : "mobile-nav-item")}>
            <Compass size={20} />
            <span>Home</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}
