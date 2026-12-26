import { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Waves,
  Layers,
  Package,
  Activity,
  Scale,
  Receipt,
  BarChart3,
  Settings,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Bell,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { ROLE_LIST, ROLE_DEFINITIONS, canAccess } from '../../lib/roles';
import { BrandLogo } from '../ui/BrandLogo';
import { GlobalSearch } from '../ui/GlobalSearch';
import { ToastContainer } from '../ui/Primitives';
import { computeFeedStock } from '../../lib/selectors';

const NAV_GROUPS = [
  {
    title: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: null },
      { to: '/ponds', label: 'Ponds & Facility', icon: Waves, perm: 'ponds' as const },
      { to: '/batches', label: 'Culture Batches', icon: Layers, perm: 'batches' as const },
      { to: '/inventory', label: 'Feed & Supplies', icon: Package, perm: 'inventory' as const },
      { to: '/observations', label: 'Observation Logs', icon: Activity, perm: 'observations' as const },
    ],
  },
  {
    title: 'Output & Commercial',
    items: [
      { to: '/harvests', label: 'Harvest & Grading', icon: Scale, perm: 'harvests' as const },
      { to: '/sales', label: 'Sales & Batch Costs', icon: Receipt, perm: 'sales' as const },
      { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, perm: 'reports' as const },
    ],
  },
  {
    title: 'System',
    items: [{ to: '/settings', label: 'Settings & Data', icon: Settings, perm: 'settings' as const }],
  },
];

export function AppShell() {
  const { data, switchRole, toggleTheme } = useAppStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Sync dark mode class on html element
  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [data.settings.theme]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  // Derive live alerts for notification bell
  const pendingObs = data.observations.filter((o) => !o.archived && o.reviewStatus === 'Pending Review');
  const lowStockItems = data.feedItems.filter((i) => {
    if (i.archived) return false;
    const s = computeFeedStock(i, data.feedTransactions);
    return s.derivedStatus === 'Low Stock' || s.derivedStatus === 'Expired' || s.isExpiringSoon;
  });
  const heldHarvests = data.harvests.filter((h) => !h.archived && h.disposition === 'Held');
  const totalAlerts = pendingObs.length + lowStockItems.length + heldHarvests.length;

  const roleDef = ROLE_DEFINITIONS[data.settings.activeRole];

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-lagoon-950 text-lagoon-100">
      <div className={`flex h-16 items-center border-b border-lagoon-800/80 px-4 ${collapsed && !isMobile ? 'justify-center' : 'justify-between'}`}>
        <button onClick={() => navigate('/')} className="text-left min-w-0">
          <BrandLogo
            logoUrl={data.settings.businessProfile.logoUrl}
            productName={data.settings.businessProfile.productName}
            compact={collapsed && !isMobile}
            darkSurface
          />
        </button>
        {isMobile && (
          <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1 text-lagoon-200 hover:bg-lagoon-800">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => !item.perm || canAccess(data.settings.activeRole, item.perm, 'read'));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-lagoon-400">
                  {group.title}
                </div>
              )}
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                            collapsed && !isMobile ? 'justify-center' : ''
                          } ${
                            isActive
                              ? 'bg-seagreen-600 text-white shadow-sm'
                              : 'text-lagoon-200 hover:bg-lagoon-900 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-lagoon-800/80 p-3">
        {(!collapsed || isMobile) && (
          <div className="mb-2.5 rounded-lg bg-lagoon-900/80 px-2.5 py-2 text-[11px] text-lagoon-300">
            <div className="flex items-center gap-1.5 font-medium text-seagreen-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Local Demo Mode
            </div>
            <div className="mt-0.5 leading-snug text-lagoon-300/90">
              Fictional records saved in browser storage only.
            </div>
          </div>
        )}
        {!isMobile && (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-lagoon-300 hover:bg-lagoon-900 hover:text-white"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" /> Collapse</>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 no-print ${collapsed ? 'w-[72px]' : 'w-60'}`}>
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full w-64 shadow-2xl">{sidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 no-print">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <GlobalSearch />
          </div>

          <div className="flex items-center gap-2">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              title={data.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {data.settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Alerts dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Operational notices"
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {totalAlerts}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Work Queue & Notices</span>
                    <span className="text-[11px] text-slate-500">{totalAlerts} active</span>
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
                    {pendingObs.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => navigate(`/observations/${o.id}`)}
                        className="block w-full rounded-lg bg-rose-50 px-2.5 py-2 text-left hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70"
                      >
                        <div className="font-medium text-rose-800 dark:text-rose-200">{o.refId} — {o.exceptionFlag}</div>
                        <div className="truncate text-[11px] text-rose-600 dark:text-rose-300">{o.exceptionSummary || o.observationNote}</div>
                      </button>
                    ))}
                    {lowStockItems.map((i) => {
                      const s = computeFeedStock(i, data.feedTransactions);
                      return (
                        <button
                          key={i.id}
                          onClick={() => navigate(`/inventory/${i.id}`)}
                          className="block w-full rounded-lg bg-amber-50 px-2.5 py-2 text-left hover:bg-amber-100 dark:bg-amber-950/40"
                        >
                          <div className="font-medium text-amber-800 dark:text-amber-200">{i.sku} — {s.derivedStatus}</div>
                          <div className="text-[11px] text-amber-700 dark:text-amber-300">
                            On hand: {s.onHand} {i.unit}{s.isExpiringSoon ? ` · Exp ${i.expiryDate}` : ''}
                          </div>
                        </button>
                      );
                    })}
                    {heldHarvests.map((h) => (
                      <button
                        key={h.id}
                        onClick={() => navigate(`/harvests/${h.id}`)}
                        className="block w-full rounded-lg bg-lagoon-50 px-2.5 py-2 text-left hover:bg-lagoon-100 dark:bg-lagoon-950/50"
                      >
                        <div className="font-medium text-lagoon-800 dark:text-lagoon-200">{h.lotCode} — Held Lot</div>
                        <div className="text-[11px] text-lagoon-600 dark:text-lagoon-300">{h.recordedWeight} {h.weightUnit} awaiting disposition</div>
                      </button>
                    ))}
                    {totalAlerts === 0 && <div className="py-4 text-center text-slate-500">All clear — no pending notices.</div>}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lagoon-900 text-xs font-bold text-seagreen-300">
                  {data.settings.activeUserName.charAt(0).toUpperCase()}
                </div>
                <div className="hidden sm:block min-w-0 max-w-[140px]">
                  <div className="truncate text-xs font-semibold text-slate-800 dark:text-white">{data.settings.activeUserName}</div>
                  <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">{roleDef.label}</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Switch Demo Role (Simulated)
                  </div>
                  <div className="space-y-1">
                    {ROLE_LIST.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          switchRole(r.id);
                          setProfileOpen(false);
                        }}
                        className={`block w-full rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          data.settings.activeRole === r.id
                            ? 'bg-lagoon-900 text-white dark:bg-seagreen-600'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="font-semibold">{r.label}</div>
                        <div className={`mt-0.5 text-[11px] ${data.settings.activeRole === r.id ? 'text-lagoon-200' : 'text-slate-500 dark:text-slate-400'}`}>
                          {r.description.slice(0, 70)}...
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Route Content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
          <Outlet />
        </main>

        {/* Subtle footer */}
        <footer className="border-t border-slate-200 bg-white px-4 py-3 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 no-print">
          <span>{data.settings.businessProfile.productName}</span>
          <span className="mx-2">·</span>
          <span>Powered by {data.settings.businessProfile.companyName}</span>
          <span className="mx-2">·</span>
          <span>Frontend demonstration only — all records are fictional local browser data.</span>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
}
