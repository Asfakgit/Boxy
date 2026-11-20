import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/Login';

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

const preloadAllPages = () => {
  Object.values(pageLoaders).forEach(load => load().catch(() => {}));
};

const PageLoader = () => (
  <div className="flex items-center justify-center py-24 text-slate-400">
    <Loader2 className="w-6 h-6 animate-spin" />
  </div>
);

const AppContent = () => {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 300));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = idle(preloadAllPages);
    return () => cancel(handle);
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <Layout>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/pos" element={<POS />} />
          <Route path="/orders" element={<OrdersHistory />} />
          <Route path="/transactions" element={<TransactionsLedger />} />
          <Route path="/items" element={<ItemManagement />} />
          <Route path="/purchases" element={<PurchaseManagement />} />
          <Route path="/customers" element={<CustomerManagement />} />
          <Route path="/suppliers" element={<SupplierManagement />} />
          <Route path="/partners" element={<PartnerManagement />} />
          <Route path="/labour" element={<LabourManagement />} />
          <Route path="/reports" element={<ReportingAnalytics />} />
          <Route path="/settings" element={<SettingsConfiguration />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppProvider>
          <Router>
            <AppContent />
          </Router>
        </AppProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
