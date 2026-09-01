// src/components/DashboardLayout.jsx
//
// Shared shell for both Clinic and Admin portals: a sidebar of section
// links (collapses to a horizontal scroll bar on mobile) plus a header
// showing who's logged in and a sign-out button. The actual section
// content renders via <Outlet /> based on the current nested route —
// see App.jsx for how /clinic/* and /admin/* routes are nested under
// this layout.

import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout({ portalLabel, navItems }) {
  const { currentUser, logout } = useAuth();

  return (
    <div className="min-h-screen bg-paper-100 md:flex">
      {/* Sidebar */}
      <aside className="border-b border-paper-300 bg-white md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center gap-2.5 px-6 py-4 md:py-6">
          <img src="/logo.png" alt="" className="h-8 w-8" />
          <div>
            <p className="font-sans text-xs uppercase tracking-[0.2em] text-amber-600">{portalLabel}</p>
            <h1 className="font-display text-lg font-semibold text-ink-900">A-Eye</h1>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-4 pb-3 md:flex-col md:overflow-visible md:px-3 md:pb-6">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-sm font-medium transition ${
                  isActive ? 'bg-ink-900 text-paper-100' : 'text-slate-600 hover:bg-paper-200'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden border-t border-paper-300 px-6 py-4 md:block">
          <p className="truncate font-sans text-xs text-slate-600">{currentUser?.email}</p>
          <button
            onClick={logout}
            className="mt-2 w-full rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 transition hover:bg-paper-100"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile-only top bar (sidebar's own sign-out block is hidden below md) */}
      <div className="flex items-center justify-between border-b border-paper-300 bg-white px-6 py-3 md:hidden">
        <span className="truncate font-sans text-xs text-slate-600">{currentUser?.email}</span>
        <button
          onClick={logout}
          className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100"
        >
          Sign out
        </button>
      </div>

      {/* Active section renders here */}
      <main className="flex-1 px-6 py-8 md:px-10 md:py-10">
        <div className="mx-auto max-w-3xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}