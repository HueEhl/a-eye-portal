import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout({ portalLabel, navItems, banner = null }) {
  const { currentUser, logout } = useAuth();

  return (
    <div className="min-h-screen bg-paper-100 md:flex md:h-screen md:overflow-hidden">
      {/* Sidebar */}
      <aside className="border-b border-paper-300 bg-white md:flex md:h-full md:w-56 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center gap-2.5 px-6 py-4 md:py-6">
          <img src="/logo.png" alt="" className="h-8 w-8" />
          <div>
            <p className="font-sans text-xs uppercase tracking-[0.2em] text-amber-600">{portalLabel}</p>
            <h1 className="font-display text-lg font-semibold text-ink-900">A-Eye</h1>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-4 pb-3 md:flex-1 md:flex-col md:overflow-y-auto md:px-3 md:pb-6">
          {navItems.map((item) =>
            item.disabled ? (
              <span
                key={item.to}
                aria-disabled="true"
                title="Complete your profile first"
                className="cursor-not-allowed whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-sm font-medium text-slate-600 opacity-50"
              >
                {item.label}
              </span>
            ) : (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-sm font-medium transition ${
                  isActive ? 'bg-ink-900 text-paper-100' : 'text-slate-600 hover:bg-paper-200'
                }`
              }
            >
              {item.label}
              {item.badge && (
                <span className="rounded-full bg-amber-500 px-2 py-0.5 font-sans text-xs font-semibold text-white">
                  {item.badge}
                </span>
              )}
            </NavLink>
            )
          )}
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

      {/*mobile-only top bar(sidebar's own sign-out block is hidden below md)*/}
      <div className="flex items-center justify-between border-b border-paper-300 bg-white px-6 py-3 md:hidden">
        <span className="truncate font-sans text-xs text-slate-600">{currentUser?.email}</span>
        <button
          onClick={logout}
          className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100"
        >
          Sign out
        </button>
      </div>

      {/* dirim reder ang active section*/}
      <main className="flex-1 px-6 py-8 md:h-full md:overflow-y-auto md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">
          {banner}
          <Outlet />
        </div>
      </main>
    </div>
  );
}