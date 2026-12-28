import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { btn, text } from './ui';

const navItemBase =
  'flex min-h-11 shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-full px-4 font-sans text-[0.9375rem] font-semibold transition ' +
  'focus:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2 focus-visible:ring-offset-white';

const PROFILE_NOTE = 'Finish your clinic profile to open the other pages.';

export default function DashboardLayout({ portalLabel, navItems, banner = null }) {
  const { currentUser, logout } = useAuth();
  const location = useLocation();
  const navRef = useRef(null);
  const anyDisabled = navItems.some((item) => item.disabled);

  // Phones: the menu is a sideways row, so bring the current page's pill into view
  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    nav.scrollTo({
      left: current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2,
      behavior: reduce ? 'auto' : 'smooth',
    });
  }, [location.pathname]);

  return (
    <div className="min-h-screen md:flex md:h-screen md:overflow-hidden">
      {/* Sidebar (a top bar on phones) */}
      <aside className="border-b border-hairline bg-glass-strong md:flex md:h-full md:w-56 md:shrink-0 md:flex-col md:border-b-0 md:border-r lg:w-64">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6 md:py-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="h-8 w-8" />
            <div>
              <p className="font-sans text-lg font-bold leading-tight text-ink sm:text-xl">A-Eye</p>
              <p className={text.caption}>{portalLabel}</p>
            </div>
          </div>
          {/* Phones only: the sidebar footer below is hidden there */}
          <button onClick={logout} title={currentUser?.email} className={`${btn.secondary} md:hidden`}>
            Log out
          </button>
        </div>

        <nav
          ref={navRef}
          aria-label="Main menu"
          className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-1 md:flex-col md:gap-1 md:overflow-y-auto md:px-3 md:pb-6"
        >
          {navItems.map((item) =>
            item.disabled ? (
              <span
                key={item.to}
                aria-disabled="true"
                title="Finish your clinic profile first"
                className={`${navItemBase} cursor-not-allowed text-ink-3 opacity-60`}
              >
                {item.label}
              </span>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `${navItemBase} ${isActive ? 'bg-primary-dark text-white' : 'text-ink hover:bg-surface-tint'}`
                }
              >
                {item.label}
                {item.badge && (
                  <span className="rounded-full border border-sunshine/40 bg-sunshine-tint px-2 py-0.5 font-sans text-sm font-semibold tabular-nums text-sunshine-text">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            )
          )}
          {anyDisabled && (
            <p className="hidden px-4 pt-2 font-sans text-sm text-ink-2 md:block">{PROFILE_NOTE}</p>
          )}
        </nav>
        {anyDisabled && <p className="px-4 pb-3 font-sans text-sm text-ink-2 md:hidden">{PROFILE_NOTE}</p>}

        <div className="hidden border-t border-separator px-6 py-4 md:block">
          <p className={`truncate ${text.caption}`} title={currentUser?.email}>
            {currentUser?.email}
          </p>
          <button onClick={logout} className={`${btn.secondary} mt-2 w-full`}>
            Log out
          </button>
        </div>
      </aside>

      {/* The active page */}
      <main className="flex-1 px-4 py-6 sm:px-6 md:h-full md:overflow-y-auto md:py-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">
          {banner}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
