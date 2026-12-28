import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { btn } from './ui';

const navItemBase =
  'flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-sm font-medium transition ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-500/40';

export default function DashboardLayout({ portalLabel, navItems, banner = null }) {
  const { currentUser, logout } = useAuth();

  return (
    <div className="min-h-screen bg-paper-100 md:flex md:h-screen md:overflow-hidden">
      {/* Sidebar (a top bar on phones) */}
      <aside className="border-b border-paper-300 bg-white md:flex md:h-full md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6 md:py-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="h-8 w-8" />
            <div>
              <p className="font-sans text-xs uppercase tracking-[0.2em] text-amber-600">{portalLabel}</p>
              <h1 className="font-display text-lg font-semibold text-ink-900">A-Eye</h1>
            </div>
          </div>
          {/* Phones only: the sidebar footer below is hidden there */}
          <button onClick={logout} title={currentUser?.email} className={`${btn.secondary} md:hidden`}>
            Log out
          </button>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-4 pb-3 md:flex-1 md:flex-col md:overflow-y-auto md:px-3 md:pb-6">
          {navItems.map((item) =>
            item.disabled ? (
              <span
                key={item.to}
                aria-disabled="true"
                title="Finish your clinic profile first"
                className={`${navItemBase} cursor-not-allowed text-slate-600 opacity-50`}
              >
                {item.label}
              </span>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `${navItemBase} ${isActive ? 'bg-ink-900 text-paper-100' : 'text-slate-600 hover:bg-paper-200'}`
                }
              >
                {item.label}
                {item.badge && (
                  <span className="rounded-full bg-amber-300 px-2 py-0.5 font-sans text-xs font-semibold text-ink-900">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            )
          )}
        </nav>

        <div className="hidden border-t border-paper-300 px-6 py-4 md:block">
          <p className="truncate font-sans text-xs text-slate-600" title={currentUser?.email}>
            {currentUser?.email}
          </p>
          <button onClick={logout} className={`${btn.secondary} mt-2 w-full`}>
            Log out
          </button>
        </div>
      </aside>

      {/* The active page */}
      <main className="flex-1 px-4 py-6 sm:px-6 md:h-full md:overflow-y-auto md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">
          {banner}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
