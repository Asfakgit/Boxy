/**
 * Ashvo POS — Live Google Sheets Database Service
 * 
 * Powered by Google Apps Script Web App (Code.gs).
 * All sales, purchases, stock deductions, and financial transactions
 * synchronize directly to your Google Sheet database.
 */

import { IS_ADMIN_AREA } from '../utils/area';
import { INITIAL_DATA, MAIN_SHEET_SETTINGS } from './mockData';

const STORAGE_KEY = 'boxy_cloud_kitchen_db_v3';
const SCRIPT_URL = import.meta.env.VITE_GOOGLE_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycby2PWFa6tvXaHpUay3NKDA3Vi6evV0AavK8vTQ8ChVPNsb3xIo3BKsFZWHrcnR3Ij-T/exec';
// Clean legacy caches to ensure 100% fresh slate
try {
  localStorage.removeItem('boxy_cloud_kitchen_db_v2');
  localStorage.removeItem('boxy_cloud_kitchen_db_v1');
  localStorage.removeItem('boxy_cloud_kitchen_db');
  localStorage.removeItem('boxy_custom_categories');
  // Logins used to be stored on the device, passwords included.
  localStorage.removeItem('boxy_users_v2');
  localStorage.removeItem('boxy_session_v2');
} catch {
  // Ignore in non-browser environments
}

const PAYMENT_METHOD_WORDS = /^(cash|upi|card|credit|online|bank|gpay|phonepe|paytm)/i;

/**
 * Older Sales tabs have a 9-column header without `taxAmount`, while the
 * backend appends 10 values per sale. Every value after `discount` then lands
 * one column to the left (tax under totalAmount, total under paymentMethod,
 * payment method under status). Detect that shape and put the values back.
 */
const repairShiftedSale = (sale) => {
  if (!sale || typeof sale !== 'object' || 'taxAmount' in sale) return sale;
  const statusLooksLikeMethod = PAYMENT_METHOD_WORDS.test(String(sale.status || ''));
  const methodIsNotText = sale.paymentMethod !== '' && sale.paymentMethod !== undefined && !Number.isNaN(Number(sale.paymentMethod));
  if (!statusLooksLikeMethod || !methodIsNotText) return sale;
  return {
    ...sale,
    taxAmount: Number(sale.totalAmount || 0),
    totalAmount: Number(sale.paymentMethod || 0),
    paymentMethod: String(sale.status),
    status: 'Completed'
  };
};

/** Transaction type written when an order is cancelled (refund / credit reversal). */
export const SALE_CANCELLED_TYPE = 'Sale Cancelled';

/**
 * Items of a sale. Sales made on this device carry an `items` list; sales read
 * back from the Sheet only have the "2x Shawarma box, 1x Mojito" summary.
 */
export const getSaleItems = (sale) => {
  if (Array.isArray(sale?.items) && sale.items.length > 0) return sale.items;
  return String(sale?.itemsSummary || '')
    .split(',')
    .map(part => part.trim().match(/^(\d+(?:\.\d+)?)\s*x\s+(.+)$/i))
    .filter(Boolean)
    .map(m => ({ quantity: Number(m[1]), productName: m[2].trim() }));
};

export const normalizeDatabase = (db) => {
  if (!db || typeof db !== 'object') return db;
  if (Array.isArray(db.sales)) {
    // The Sales tab can't be relied on to keep a status column (see above), so a
    // cancellation is stored as a "Sale Cancelled" entry in Transactions.
    const cancelled = new Set(
      (Array.isArray(db.transactions) ? db.transactions : [])
        .filter(t => String(t?.type || '') === SALE_CANCELLED_TYPE)
        .map(t => String(t.reference || ''))
    );
    db.sales = db.sales.map(repairShiftedSale).map(s =>
      s && cancelled.has(String(s.invoiceNumber)) && s.status !== 'Cancelled' ? { ...s, status: 'Cancelled' } : s
    );
  }
  // The app always uses Indian Rupees, whatever an older saved setting says.
  db.settings = { ...(db.settings || {}), currencySymbol: '₹' };
  return db;
};

const LEGACY_DEMO_PARTNER_IDS = new Set(['PRT-001', 'PRT-002', 'PRT-003']);
const LEGACY_DEMO_LABOURER_IDS = new Set(['LBR-001', 'LBR-002']);

const LAST_DB_KEY = 'boxy_last_db_key';

/** Login screen: no records, just the logo and name last used on this device. */
const signedOutDatabase = () => {
  try {
    const last = JSON.parse(localStorage.getItem(localStorage.getItem(LAST_DB_KEY) || STORAGE_KEY));
    return { ...INITIAL_DATA, settings: { ...INITIAL_DATA.settings, ...last?.settings } };
  } catch {
    return INITIAL_DATA;
  }
};

/**
 * ============================================================================
 * Offline Outbox
 * ----------------------------------------------------------------------------
 * Writes that cannot reach Google Sheets (no network) are persisted here in
 * order and replayed once connectivity returns. Each entry carries a stable
 * requestId that identifies it in the queue.
 * ============================================================================
 */
const OUTBOX_STORAGE_KEY = 'boxy_sync_outbox_v1';

// Write actions that are safe to queue and replay later.
const QUEUEABLE_ACTIONS = new Set([
  'recordSale', 'recordPurchase', 'recordExpense',
  'recordCustomerPayment', 'recordSupplierPayment',
  'saveRow', 'deleteRow', 'adjustStock'
]);

const newRequestId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// A fetch() rejection means the request never got a response (offline, DNS, timeout).
class NetworkError extends Error {}

// The backend refused the login or the sheet (session ended, sheet changed).
class AccessError extends Error {}

let accessLostHandler = null;
/** Called with (code, token, message) when the backend ends a session. */
export const onAccessLost = (fn) => {
  accessLostHandler = fn;
  return () => { if (accessLostHandler === fn) accessLostHandler = null; };
};

const postToBackend = async (body) => {
  try {
    // Use text/plain to avoid browser CORS preflight blocker on Google Apps Script
    return await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    throw new NetworkError(e?.message || 'Network request failed', { cause: e });
  }
};

const backendError = (json, token) => {
  const message = json?.message || 'Failed request to Google Sheets';
  if (json?.code === 'UNAVAILABLE') return new NetworkError(message);
  if (json?.code === 'AUTH' || json?.code === 'SHEET') {
    accessLostHandler?.(json.code, token, message);
    return new AccessError(message);
  }
  const error = new Error(message);
  error.code = json?.code;
  return error;
};

/** Login and user-management requests. These need internet and are never queued. */
export const accountRequest = async (action, payload = {}, token = undefined) => {
  let response;
  try {
    response = await postToBackend({ ...payload, action, token });
  } catch (e) {
    // The browser also reports a refusal from Google (script not approved or not
    // deployed yet) as a failed connection, so only blame the internet when offline.
    throw new Error(isOffline()
      ? 'You are offline. Connect to the internet and try again.'
      : 'Could not reach the Ashvo POS server. If your internet works, the administrator still has to finish the Google script setup.', { cause: e });
  }
  const json = await response.json().catch(() => null);
  if (!json) throw new Error('The server did not answer correctly. Check the Apps Script deployment.');
  if (json.status !== 'success') {
    if (/unknown post action/i.test(json.message || '')) {
      throw new Error('The Apps Script is an old version. Deploy the latest backend/Code.gs.');
    }
    throw backendError(json, token);
  }
  return json.data;
};

// Shared by every store on the same sheet, so a queue is never sent twice.
const outboxListeners = new Map();
const flushPromises = new Map();

/**
 * Local database, offline queue and API for one signed-in session.
 *
 * Everything on the device is stored per Google Sheet, so one user's data and
 * unsynced changes can never end up in another user's sheet. The main sheet
 * keeps the original key names, so data saved by older versions stays in place.
 */
export const createStore = (session) => {
  const signedIn = Boolean(session);
  const scope = !signedIn || session.sheet.isMain ? '' : `_${session.sheet.id}`;
  const scopedKey = (name) => `${name}${scope}`;
  const DB_KEY = scopedKey(STORAGE_KEY);
  const OUTBOX_KEY = scopedKey(OUTBOX_STORAGE_KEY);

  // Business details used on bills until they are changed in Settings.
  const ownerName = session?.sheet?.ownerName;
  const defaultSettings = {
    ...INITIAL_DATA.settings,
    ...(session?.sheet?.isMain
      ? MAIN_SHEET_SETTINGS
      : ownerName && { companyName: ownerName, invoiceFooter: `Thank you for choosing ${ownerName}!` })
  };
  const initialData = { ...INITIAL_DATA, settings: defaultSettings };
  const withDefaultSettings = (settings) => {
    const merged = { ...defaultSettings, ...settings };
    // "/logo.jpg" was Boxy's logo before it became the Ashvo POS logo.
    if (session?.sheet?.isMain && merged.logo === '/logo.jpg') merged.logo = MAIN_SHEET_SETTINGS.logo;
    return merged;
  };

  // The admin area may open any company's data; the login screen should not show it.
  if (signedIn && !IS_ADMIN_AREA) {
    try { localStorage.setItem(LAST_DB_KEY, DB_KEY); } catch { /* storage blocked */ }
  }

  const getDatabase = () => {
    if (!signedIn) return signedOutDatabase();
    const saved = localStorage.getItem(DB_KEY);
    if (!saved) {
      localStorage.setItem(DB_KEY, JSON.stringify(initialData));
      return initialData;
    }
    try {
      const parsed = normalizeDatabase(JSON.parse(saved));
      if (parsed.settings && (parsed.settings.taxRate === 5 || parsed.settings.taxRate === undefined)) {
        parsed.settings.taxRate = 0;
        localStorage.setItem(DB_KEY, JSON.stringify(parsed));
      }
      if (Array.isArray(parsed.products)) {
        parsed.products = parsed.products.map(p => ({
          ...p,
          currentStock: p.currentStock !== undefined && p.currentStock !== '' ? Number(p.currentStock) : 0
        }));
      }
      if (Array.isArray(parsed.rawMaterials)) {
        parsed.rawMaterials = parsed.rawMaterials.map(rm => ({
          ...rm,
          currentStock: rm.currentStock !== undefined && rm.currentStock !== '' ? Number(rm.currentStock) : 0
        }));
      }
      if (!Array.isArray(parsed.recipes)) {
        parsed.recipes = [];
      }
      if (!Array.isArray(parsed.partners)) {
        parsed.partners = [];
      }
      if (!Array.isArray(parsed.labourers)) {
        parsed.labourers = [];
      }
      // Older versions seeded sample partners/labourers into every install.
      // Drop them by their exact seed IDs (real records get 4-digit IDs).
      const partnerCount = parsed.partners.length;
      const labourerCount = parsed.labourers.length;
      parsed.partners = parsed.partners.filter(p => !LEGACY_DEMO_PARTNER_IDS.has(p?.id));
      parsed.labourers = parsed.labourers.filter(l => !LEGACY_DEMO_LABOURER_IDS.has(l?.id));
      if (parsed.partners.length !== partnerCount || parsed.labourers.length !== labourerCount) {
        localStorage.setItem(DB_KEY, JSON.stringify(parsed));
      }
      if (!Array.isArray(parsed.partnerWithdrawals)) {
        parsed.partnerWithdrawals = [];
      }
      if (!Array.isArray(parsed.salaryPayments)) {
        parsed.salaryPayments = [];
      }
      if (!Array.isArray(parsed.attendance)) {
        parsed.attendance = [];
      }
      return { ...initialData, ...parsed, settings: withDefaultSettings(parsed.settings) };
    } catch {
      localStorage.setItem(DB_KEY, JSON.stringify(initialData));
      return initialData;
    }
  };

  const saveDatabase = (db) => {
    if (!signedIn) return;
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  };

  const getOutbox = () => {
    if (!signedIn) return [];
    try {
      const list = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };

  const setOutbox = (list) => {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
    (outboxListeners.get(scope) || []).forEach(fn => {
      try { fn(list.length); } catch { /* listener errors are non-fatal */ }
    });
  };

  const getPendingSyncCount = () => getOutbox().length;

  const subscribeOutbox = (fn) => {
    if (!outboxListeners.has(scope)) outboxListeners.set(scope, new Set());
    const listeners = outboxListeners.get(scope);
    listeners.add(fn);
    return () => listeners.delete(fn);
  };

  const enqueue = (entry) => {
    setOutbox([...getOutbox(), entry]);
  };

  /**
   * Replay queued writes in order. Stops at the first network failure (still
   * offline). Entries the server explicitly rejects are dropped so a single bad
   * row can never block the rest of the queue forever.
   * Resolves to the number of entries still pending.
   */
  const flushOutbox = () => {
    if (flushPromises.has(scope)) return flushPromises.get(scope);
    const flushing = (async () => {
      while (getOutbox().length > 0) {
        if (isOffline()) break;
        const [entry] = getOutbox();
        try {
          await executeRequest(entry.action, entry.payload, 'POST');
        } catch (err) {
          if (err instanceof NetworkError || err instanceof AccessError) break;
          console.error(`Dropping queued [${entry.action}] rejected by server:`, err);
        }
        setOutbox(getOutbox().filter(e => e.payload?.requestId !== entry.payload?.requestId));
      }
      return getOutbox().length;
    })().finally(() => flushPromises.delete(scope));
    flushPromises.set(scope, flushing);
    return flushing;
  };

  const clearOutbox = () => setOutbox([]);

  /**
   * Request entry point. Queueable writes go through the outbox when offline,
   * when earlier writes are still pending (to keep ordering), or on network failure.
   */
  const apiRequest = async (action, payload = {}, method = 'POST') => {
    if (method === 'POST' && QUEUEABLE_ACTIONS.has(action)) {
      const entry = { action, payload: { ...payload, requestId: newRequestId() }, queuedAt: new Date().toISOString() };
      if (isOffline() || getOutbox().length > 0) {
        enqueue(entry);
        flushOutbox();
        return { queued: true };
      }
      try {
        return await executeRequest(action, entry.payload, method);
      } catch (err) {
        if (err instanceof NetworkError || err instanceof AccessError) {
          enqueue(entry);
          return { queued: true };
        }
        throw err;
      }
    }
    return executeRequest(action, payload, method);
  };

  /**
   * Direct Live Request Engine to Google Apps Script
   */
  const executeRequest = async (action, payload = {}, method = 'POST') => {
    try {
      const response = await postToBackend({ ...payload, action, token: session?.token, sheetId: session?.sheet?.id });

      const text = await response.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (e) {
        console.error('Google Sheets returned non-JSON response:', text, e);
        throw new Error('Google Sheets API did not return valid JSON.', { cause: e });
      }

      if (json && json.status === 'success') {
        // Sync to local cache
        if (action === 'getAllData' && json.data) {
          // Business details live on the device, not in the Sheet: keep them.
          json.data.settings = { ...getDatabase().settings, ...json.data.settings };
          normalizeDatabase(json.data);
          saveDatabase(json.data);
        }
        return json.data;
      } else {
        throw backendError(json, session?.token);
      }
    } catch (error) {
      console.error(`Google Sheets API call [${action}] failed:`, error);
      // Return cached data if available for GET requests, else re-throw
      if (method === 'GET') {
        const db = getDatabase();
        if (action === 'getAllData') return db;
        if (action === 'getTransactions') return db.transactions || [];
        if (action === 'getDashboardMetrics') {
          const todayStr = new Date().toISOString().split('T')[0];
          const todaySales = (db.sales || []).filter(s => String(s.date).startsWith(todayStr)).reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
          const totalSales = (db.sales || []).reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
          const todayPurchases = (db.purchases || []).filter(p => String(p.date).startsWith(todayStr)).reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
          const totalPurchases = (db.purchases || []).reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
          const totalExpenses = (db.expenses || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);
          const grossProfit = (db.sales || []).reduce((sum, s) => sum + Number(s.grossProfit || 0), 0);
          const netProfit = grossProfit - totalExpenses;
          const outstandingReceivables = (db.customers || []).reduce((sum, c) => sum + Number(c.outstandingBalance || 0), 0);
          const lowStockCount = (db.rawMaterials || []).filter(rm => Number(rm.currentStock || 0) <= Number(rm.minStock || 0)).length;

          return {
            todaySales,
            totalSales,
            todayPurchases,
            totalPurchases,
            totalExpenses,
            grossProfit,
            netProfit,
            outstandingReceivables,
            lowStockCount,
            salesCount: (db.sales || []).length,
            purchasesCount: (db.purchases || []).length
          };
        }
      }
      throw error;
    }
  };

  const api = {
    getAllData: () => apiRequest('getAllData', {}, 'GET'),
    getTransactions: () => apiRequest('getTransactions', {}, 'GET'),
    getDashboardMetrics: () => apiRequest('getDashboardMetrics', {}, 'GET'),
    recordSale: (saleData) => apiRequest('recordSale', { data: saleData }),
    recordPurchase: (purchaseData) => apiRequest('recordPurchase', { data: purchaseData }),
    recordExpense: (expenseData) => apiRequest('recordExpense', { data: expenseData }),
    recordCustomerPayment: (customerId, amount, paymentMethod = 'Cash') => 
      apiRequest('recordCustomerPayment', { data: { customerId, amount, paymentMethod } }),
    recordSupplierPayment: (supplierId, amount, paymentMethod = 'Bank Transfer') => 
      apiRequest('recordSupplierPayment', { data: { supplierId, amount, paymentMethod } }),
    saveRow: (sheetName, data) => apiRequest('saveRow', { sheetName, data }),
    deleteRow: (sheetName, id) => apiRequest('deleteRow', { sheetName, id, data: { id, code: id } }),
    savePartner: (data) => apiRequest('saveRow', { sheetName: 'Partners', data }),
    deletePartner: (id) => apiRequest('deleteRow', { sheetName: 'Partners', id }),
    saveLabourer: (data) => apiRequest('saveRow', { sheetName: 'Labourers', data }),
    deleteLabourer: (id) => apiRequest('deleteRow', { sheetName: 'Labourers', id }),
    recordPartnerWithdrawal: (data) => apiRequest('saveRow', { sheetName: 'Partner Withdrawals', data }),
    deletePartnerWithdrawal: (id) => apiRequest('deleteRow', { sheetName: 'Partner Withdrawals', id }),
    recordSalaryPayment: (data) => apiRequest('saveRow', { sheetName: 'Salary Payments', data }),
    deleteSalaryPayment: (id) => apiRequest('deleteRow', { sheetName: 'Salary Payments', id }),
    recordAttendance: (data) => apiRequest('saveRow', { sheetName: 'Attendance', data }),
    adjustStock: (data) => apiRequest('adjustStock', { data }),
    setupSheets: () => apiRequest('setupSheets', {}, 'GET'),
    cleanupDatabase: () => apiRequest('cleanupDatabase', {}, 'POST'),
    clearAllData: async () => {
      clearOutbox();
      localStorage.removeItem(DB_KEY);
      localStorage.setItem(DB_KEY, JSON.stringify(initialData));
      try {
        return await apiRequest('clearAllData', {}, 'POST');
      } catch (err) {
        if (err instanceof AccessError) throw err;
        console.warn('Backend clear all data:', err);
        return { success: true };
      }
    },
    purgeAndRefetch: async () => {
      // Never discard local data that hasn't reached the cloud yet.
      const pending = await flushOutbox();
      if (pending > 0) {
        throw new Error(`${pending} change(s) are still waiting to sync. Connect to the internet and try again.`);
      }
      saveDatabase({ ...initialData, settings: getDatabase().settings });
      return apiRequest('getAllData', {}, 'GET');
    }
  };

  return {
    signedIn, scopedKey, api, getDatabase, saveDatabase,
    flushOutbox, getPendingSyncCount, subscribeOutbox
  };
};
