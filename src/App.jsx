import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminLockProvider } from './context/AdminLockContext';
import { AdminRoute } from './components/admin/AdminLock';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/Login';
import { IS_ADMIN_AREA } from './utils/area';

// Pages are split into their own chunks so the app (and login screen) opens
// quickly on phones. They are all preloaded right after sign-in, so moving
// between screens stays instant and works offline.
const pageLoaders = {
  Dashboard: () => import('./pages/Dashboard'),
  POS: () => import('./pages/POS'),
  OrdersHistory: () => import('./pages/OrdersHistory'),
  TransactionsLedger: () => import('./pages/TransactionsLedger'),
  PurchaseManagement: () => import('./pages/PurchaseManagement'),
  CustomerManagement: () => import('./pages/CustomerManagement'),
  SupplierManagement: () => import('./pages/SupplierManagement'),
  ReportingAnalytics: () => import('./pages/ReportingAnalytics'),
  SettingsConfiguration: () => import('./pages/SettingsConfiguration'),
  ItemManagement: () => import('./pages/ItemManagement'),
  PartnerManagement: () => import('./pages/PartnerManagement'),
  LabourManagement: () => import('./pages/LabourManagement'),
};

const page = (name) => lazy(() => pageLoaders[name]().then(m => ({ default: m[name] })));

const Dashboard = page('Dashboard');
const POS = page('POS');
const OrdersHistory = page('OrdersHistory');
const TransactionsLedger = page('TransactionsLedger');
const PurchaseManagement = page('PurchaseManagement');
const CustomerManagement = page('CustomerManagement');
const SupplierManagement = page('SupplierManagement');
const ReportingAnalytics = page('ReportingAnalytics');
const SettingsConfiguration = page('SettingsConfiguration');
const ItemManagement = page('ItemManagement');
const PartnerManagement = page('PartnerManagement');
const LabourManagement = page('LabourManagement');
const AdminPanel = lazy(() => import('./pages/AdminPanel').then(m => ({ default: m.AdminPanel })));

const preloadAllPages = () => {
  Object.values(pageLoaders).forEach(load => load().catch(() => {}));
};

const PageLoader = () => (
  <div className="flex items-center justify-center py-24 text-slate-400">
    <Loader2 className="w-6 h-6 animate-spin" />
  </div>
);

const AppContent = () => {
  const { isAuthenticated, isViewingOtherSheet } = useAuth();
  const showAdminPanel = IS_ADMIN_AREA && !isViewingOtherSheet;
  const location = useLocation();

  useEffect(() => {
    if (!isAuthenticated || showAdminPanel) return undefined;
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 300));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = idle(preloadAllPages);
    return () => cancel(handle);
  }, [isAuthenticated, showAdminPanel]);

  if (!isAuthenticated) {
    return <Login />;
  }

  if (showAdminPanel) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}><AdminPanel /></Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <Layout>
      <ErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/pos" element={<POS />} />
            <Route path="/orders" element={<OrdersHistory />} />
            <Route path="/transactions" element={<AdminRoute><TransactionsLedger /></AdminRoute>} />
            <Route path="/items" element={<ItemManagement />} />
            <Route path="/purchases" element={<PurchaseManagement />} />
            <Route path="/customers" element={<CustomerManagement />} />
            <Route path="/suppliers" element={<SupplierManagement />} />
            <Route path="/partners" element={<AdminRoute><PartnerManagement /></AdminRoute>} />
            <Route path="/labour" element={<AdminRoute><LabourManagement /></AdminRoute>} />
            <Route path="/reports" element={<AdminRoute><ReportingAnalytics /></AdminRoute>} />
            <Route path="/settings" element={<AdminRoute><SettingsConfiguration /></AdminRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
};

// Each Google Sheet gets a fresh AppProvider, so nothing (cart, records, sync)
// carries over between users.
const SheetProvider = ({ children }) => {
  const { activeSheet } = useAuth();
  return <AppProvider key={activeSheet?.id || 'signed-out'}>{children}</AppProvider>;
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SheetProvider>
          <AdminLockProvider>
            <Router basename={IS_ADMIN_AREA ? '/admin' : '/'}>
              <AppContent />
            </Router>
          </AdminLockProvider>
        </SheetProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
