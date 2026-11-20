import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useBackHandler } from '../../hooks/useBackHandler';
import { ToastContainer } from '../ui/Toast';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import logoImg from '../../assets/logo.jpeg';
import {
  LayoutDashboard,
  ShoppingBag,
  Receipt,
  ArrowLeftRight,
  Truck,
  Package,
  Users,
  Building2,
  FileSpreadsheet,
  Settings as SettingsIcon,
  Sun,
  Moon,
  Menu as MenuIcon,
  X,
  RefreshCw,
  LogOut,
  PanelLeft,
  PanelLeftClose,
  HeartHandshake,
  HardHat,
  CloudOff,
  CloudUpload,
  Plus
} from 'lucide-react';

const PAGE_TITLES = {
  '/': 'Dashboard',
  '/pos': 'POS Billing',
  '/orders': 'Orders & Invoices',
  '/transactions': 'Cash Flow',
  '/purchases': 'Purchases',
  '/items': 'Stock & Items',
  '/customers': 'Customers',
  '/suppliers': 'Suppliers',
  '/partners': 'Partners',
  '/labour': 'Labour & Staff',
  '/reports': 'Reports',
  '/settings': 'Settings'
};

const NAVIGATION_SECTIONS = [
  {
    title: 'Sales',
    items: [
      { name: 'Dashboard', path: '/', icon: LayoutDashboard },
      { name: 'POS Billing', path: '/pos', icon: ShoppingBag },
      { name: 'Orders & Invoices', path: '/orders', icon: Receipt },
    ]
  },
  {
    title: 'Kitchen',
    items: [
      { name: 'Stock & Items', path: '/items', icon: Package },
      { name: 'Purchases', path: '/purchases', icon: Truck },
      { name: 'Cash Flow', path: '/transactions', icon: ArrowLeftRight },
    ]
  },
  {
    title: 'People',
    items: [
      { name: 'Partners', path: '/partners', icon: HeartHandshake },
      { name: 'Labour & Staff', path: '/labour', icon: HardHat },
      { name: 'Customers', path: '/customers', icon: Users },
      { name: 'Suppliers', path: '/suppliers', icon: Building2 },
    ]
  },
  {
    title: 'Admin',
    items: [
      { name: 'Reports', path: '/reports', icon: FileSpreadsheet },
      { name: 'Settings', path: '/settings', icon: SettingsIcon },
    ]
  }
];

const BOTTOM_TABS = [
  { name: 'Home', path: '/', icon: LayoutDashboard },
  { name: 'POS', path: '/pos', icon: ShoppingBag },
  { name: 'Orders', path: '/orders', icon: Receipt },
  { name: 'Stock', path: '/items', icon: Package },
];

const navItemClass = (isActive, collapsed = false) => `
  flex items-center gap-3 rounded-lg text-sm transition-colors
  ${collapsed ? 'justify-center w-11 h-11 mx-auto' : 'px-3 py-2.5'}
  ${isActive
    ? 'bg-indigo-50 text-indigo-700 font-medium dark:bg-neutral-900 dark:text-white'
    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white'}
`;

const UserRow = ({ user, onLogout, compact = false }) => (
  <div className={`flex items-center ${compact ? 'flex-col gap-2' : 'gap-3 px-2 py-1.5'}`}>
    <div
      className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-neutral-800 text-indigo-700 dark:text-neutral-200 flex items-center justify-center text-sm font-semibold uppercase shrink-0"
      title={compact ? `${user?.name || user?.username || 'User'} (${user?.role || 'Staff'})` : undefined}
    >
      {user?.username?.[0] || 'U'}
    </div>
    {!compact && (
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user?.name || user?.username || 'Admin'}</p>
        <p className="text-xs text-slate-500 dark:text-neutral-500 truncate">{user?.role || 'Staff'}</p>
      </div>
    )}
    <button
      type="button"
      onClick={onLogout}
      title="Log out"
      aria-label="Log out"
      className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
    >
      <LogOut className="w-4 h-4" />
    </button>
  </div>
);

export const Layout = ({ children }) => {
  const { theme, toggleTheme } = useTheme();
  const {
    data, refreshData, isSyncing, isOnline, pendingSyncCount,
    confirmDialog, showConfirmDialog, closeConfirmDialog
  } = useApp();
  const { currentUser, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('boxy_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef(null);

  const logoSrc = data?.settings?.logo || logoImg;
  const pageTitle = PAGE_TITLES[location.pathname] || 'Boxy';

  // Android back button closes the drawer first.
  useBackHandler(mobileMenuOpen, () => setMobileMenuOpen(false));

  // Each screen starts at the top.
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [location.pathname]);

  const toggleSidebar = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('boxy_sidebar_collapsed', String(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const confirmLogout = () => {
    setMobileMenuOpen(false);
    showConfirmDialog({
      title: 'Log out?',
      message: 'You will need to sign in again to use Boxy.',
      type: 'danger',
      icon: 'logout',
      confirmText: 'Log out',
      onConfirm: logout
    });
  };

  const syncChip = !isOnline ? (
    <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" title="No internet. Changes are saved on this device and will sync later.">
      <CloudOff className="w-4 h-4" />
      <span className="hidden sm:inline">Offline</span>
      {pendingSyncCount > 0 && <span>· {pendingSyncCount}</span>}
    </span>
  ) : pendingSyncCount > 0 ? (
    <button
      type="button"
      onClick={() => refreshData()}
      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-neutral-900 dark:text-indigo-300"
      title="Changes waiting to sync. Tap to sync now."
    >
      <CloudUpload className="w-4 h-4" />
      <span>{pendingSyncCount}<span className="hidden sm:inline"> pending</span></span>
    </button>
  ) : null;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-slate-50 dark:bg-black text-slate-800 dark:text-neutral-100 select-none">
      {/* Desktop / tablet sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 pt-safe pb-safe pl-safe transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-60'
        }`}
      >
        <div className={`flex items-center h-16 shrink-0 ${sidebarCollapsed ? 'justify-center' : 'justify-between px-4'}`}>
          <button type="button" onClick={toggleSidebar} className="flex items-center gap-3 min-w-0" title="Boxy Cloud Kitchen">
            <img src={logoSrc} alt="Boxy logo" className="w-9 h-9 rounded-xl object-cover shrink-0" />
            {!sidebarCollapsed && (
              <span className="min-w-0 text-left">
                <span className="block text-base font-semibold text-slate-900 dark:text-white leading-tight">Boxy</span>
                <span className="block text-xs text-slate-500 dark:text-neutral-500 truncate">Cloud Kitchen</span>
              </span>
            )}
          </button>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              title="Collapse sidebar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          {NAVIGATION_SECTIONS.map((section, idx) => (
            <div key={section.title} className="space-y-0.5">
              {sidebarCollapsed
                ? idx > 0 && <div className="mx-3 mb-2 border-t border-slate-100 dark:border-neutral-800" />
                : <p className="px-3 pb-1 text-xs font-medium text-slate-400 dark:text-neutral-500">{section.title}</p>}
              {section.items.map(item => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    title={sidebarCollapsed ? item.name : undefined}
                    className={navItemClass(isActive, sidebarCollapsed)}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                    {!sidebarCollapsed && <span className="truncate">{item.name}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-100 dark:border-neutral-800 p-3 space-y-2">
          <UserRow user={currentUser} onLogout={confirmLogout} compact={sidebarCollapsed} />
          <button
            type="button"
            onClick={() => refreshData()}
            disabled={isSyncing}
            title="Sync with Google Sheets"
            className="w-full h-9 flex items-center justify-center gap-2 rounded-lg text-sm text-slate-600 dark:text-neutral-300 border border-slate-200 dark:border-neutral-800 hover:bg-slate-50 dark:hover:bg-neutral-900 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
            {!sidebarCollapsed && <span>{isSyncing ? 'Syncing…' : 'Sync data'}</span>}
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="shrink-0 border-b border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 pt-safe pr-safe pl-safe md:pl-0 z-20">
          <div className="h-14 md:h-16 flex items-center justify-between gap-3 px-3 sm:px-4 md:px-6">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden w-10 h-10 -ml-1 rounded-lg flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-900"
                aria-label="Open menu"
              >
                <MenuIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={toggleSidebar}
                className="hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-neutral-900"
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {sidebarCollapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
              <h1 className="text-base md:text-lg font-semibold text-slate-900 dark:text-white truncate">{pageTitle}</h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {syncChip}

              <button
                type="button"
                onClick={() => refreshData()}
                disabled={isSyncing}
                className="md:hidden w-10 h-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-900 disabled:opacity-60"
                aria-label="Sync data"
              >
                <RefreshCw className={`w-[18px] h-[18px] ${isSyncing ? 'animate-spin' : ''}`} />
              </button>

              {location.pathname !== '/pos' && (
                <button
                  type="button"
                  onClick={() => navigate('/pos')}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>New sale</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                className="w-10 h-10 md:w-9 md:h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-900 transition-colors"
                title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
              </button>
            </div>
          </div>
        </header>

        <main ref={mainRef} className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 md:px-6 lg:px-8 pt-4 md:pt-6 pb-bottom-nav md:pb-8">
          <div key={location.pathname} className="max-w-7xl mx-auto space-y-6 animate-fadeIn">
            {children}
          </div>
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="md:hidden hide-on-keyboard fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 pb-safe px-safe">
          <div className="h-16 grid grid-cols-5">
            {BOTTOM_TABS.map(tab => {
              const Icon = tab.icon;
              const isActive = location.pathname === tab.path;
              return (
                <NavLink
                  key={tab.path}
                  to={tab.path}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                    isActive ? 'text-indigo-600 dark:text-indigo-400 font-medium' : 'text-slate-500 dark:text-neutral-500'
                  }`}
                >
                  <span className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${isActive ? 'bg-indigo-50 dark:bg-neutral-900' : ''}`}>
                    <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.8} />
                  </span>
                  <span>{tab.name}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-neutral-500"
            >
              <span className="flex items-center justify-center w-12 h-7">
                <MenuIcon className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/50 animate-fadeIn" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-[300px] max-w-[85vw] h-full flex flex-col bg-white dark:bg-neutral-950 shadow-xl animate-slideRight pt-safe pb-safe pl-safe">
            <div className="flex items-center justify-between h-16 px-4 border-b border-slate-100 dark:border-neutral-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <img src={logoSrc} alt="Boxy logo" className="w-9 h-9 rounded-xl object-cover" />
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-white leading-tight">Boxy</p>
                  <p className="text-xs text-slate-500 dark:text-neutral-500 truncate">Cloud Kitchen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-900"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-5">
              {NAVIGATION_SECTIONS.map(section => (
                <div key={section.title} className="space-y-0.5">
                  <p className="px-3 pb-1 text-xs font-medium text-slate-400 dark:text-neutral-500">{section.title}</p>
                  {section.items.map(item => {
                    const Icon = item.icon;
                    const isActive = location.pathname === item.path;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => setMobileMenuOpen(false)}
                        className={navItemClass(isActive)}
                      >
                        <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                        <span>{item.name}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="border-t border-slate-100 dark:border-neutral-800 p-3">
              <UserRow user={currentUser} onLogout={confirmLogout} />
            </div>
          </div>
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog
          isOpen={Boolean(confirmDialog)}
          onClose={closeConfirmDialog}
          {...confirmDialog}
        />
      )}

      <ToastContainer />
    </div>
  );
};
