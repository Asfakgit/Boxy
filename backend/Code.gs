/**
 * ============================================================================
 * Ashvo POS — Streamlined Google Apps Script Backend (Code.gs)
 * ============================================================================
 * 
 * Clean, lightweight 8-Table Architecture:
 *  1. Transactions   — Master cash flow audit log (All Money IN / OUT)
 *  2. Sales          — Customer POS orders & invoices with readable item summaries
 *  3. Products       — Menu items with LIVE STOCK tracking, unit, min reorder alert
 *  4. Raw Materials  — Kitchen stock inventory, ingredients & restocking
 *  5. Purchases      — Supplier restocking invoices & payable settlements
 *  6. Expenses       — Daily operational overheads (Gas, Utilities, Wages)
 *  7. Customers      — B2B client accounts and credit balances
 *  8. Suppliers      — Vendor contacts and payables
 *
 * Logins: every user has their own username, password and Google Sheet. Users
 * are kept in this script's Script Properties (passwords are salted + hashed).
 *
 * First-time setup (see README "Users and separate Google Sheets"):
 *  1. Deploy as a web app: execute as "Me", access "Anyone"
 *  2. Run setupAdmin() from the editor, approve the permissions and copy the code
 *  3. Open the app's address followed by /admin?setup and enter the code
 */

// Original Google Sheet, holding Boxy Cloud Kitchen's data. In the app, add Boxy
// as a user linked to this sheet. Every other user gets a sheet of their own.
const SPREADSHEET_ID = '19VZ70qy1rUHsBTfn1FSUyjqarB56VujZJR7UcJqZXb8';

const SHEET_NAMES = {
  TRANSACTIONS: 'Transactions',
  SALES: 'Sales',
  PRODUCTS: 'Products',
  RAW_MATERIALS: 'Raw Materials',
  PURCHASES: 'Purchases',
  EXPENSES: 'Expenses',
  CUSTOMERS: 'Customers',
  SUPPLIERS: 'Suppliers',
  RECIPES: 'Recipes',
  PARTNERS: 'Partners',
  LABOURERS: 'Labourers',
  PARTNER_WITHDRAWALS: 'Partner Withdrawals',
  SALARY_PAYMENTS: 'Salary Payments',
  ATTENDANCE: 'Attendance'
};

const UNWANTED_SHEETS = [
  'Employees',
  'Units',
  'Categories',
  'Settings',
  'Sale Items',
  'Purchase Items',
  'Dashboard Cache',
  'Sheet1'
];

// Clean, streamlined column definitions with full stock support
const SCHEMAS = {
  [SHEET_NAMES.TRANSACTIONS]: ['id', 'date', 'flow', 'type', 'partyName', 'reference', 'amount', 'paymentMethod', 'notes'],
  [SHEET_NAMES.SALES]: ['invoiceNumber', 'date', 'customerName', 'itemsSummary', 'subtotal', 'discount', 'taxAmount', 'totalAmount', 'paymentMethod', 'status'],
  [SHEET_NAMES.PRODUCTS]: ['code', 'name', 'category', 'sellingPrice', 'costPrice', 'currentStock', 'minStock', 'unit', 'status', 'image'],
  [SHEET_NAMES.RAW_MATERIALS]: ['id', 'name', 'category', 'currentStock', 'unit', 'costPrice', 'minStock'],
  [SHEET_NAMES.PURCHASES]: ['purchaseNumber', 'date', 'supplierName', 'itemsSummary', 'totalAmount', 'amountPaid', 'paymentStatus', 'paymentMethod', 'notes'],
  [SHEET_NAMES.EXPENSES]: ['id', 'date', 'category', 'amount', 'paymentMethod', 'description'],
  [SHEET_NAMES.CUSTOMERS]: ['id', 'name', 'phone', 'address', 'outstandingBalance', 'creditLimit'],
  [SHEET_NAMES.SUPPLIERS]: ['id', 'name', 'phone', 'address', 'outstandingBalance'],
  [SHEET_NAMES.RECIPES]: ['id', 'productCode', 'productName', 'rawMaterialId', 'rawMaterialName', 'quantity', 'unit', 'costPerUnit', 'totalCost'],
  [SHEET_NAMES.PARTNERS]: ['id', 'name', 'phone', 'address', 'joiningDate', 'profitShare', 'isPartner', 'isLabour', 'status', 'notes'],
  [SHEET_NAMES.LABOURERS]: ['id', 'partnerId', 'name', 'phone', 'jobRole', 'salaryType', 'salaryAmount', 'workingDays', 'status', 'joiningDate'],
  [SHEET_NAMES.PARTNER_WITHDRAWALS]: ['id', 'partnerId', 'partnerName', 'date', 'amount', 'paymentMethod', 'notes'],
  [SHEET_NAMES.SALARY_PAYMENTS]: ['id', 'labourId', 'labourName', 'date', 'month', 'amount', 'paymentMethod', 'notes'],
  [SHEET_NAMES.ATTENDANCE]: ['id', 'labourId', 'labourName', 'date', 'status', 'workingHours', 'notes']
};

// Distinct tab colors for clean visual navigation in Google Sheets
const TAB_COLORS = {
  [SHEET_NAMES.TRANSACTIONS]: '#10b981', // Emerald
  [SHEET_NAMES.SALES]: '#4f46e5',        // Indigo
  [SHEET_NAMES.PRODUCTS]: '#7c3aed',     // Purple
  [SHEET_NAMES.RAW_MATERIALS]: '#f59e0b',// Amber
  [SHEET_NAMES.PURCHASES]: '#0284c7',   // Sky
  [SHEET_NAMES.EXPENSES]: '#e11d48',    // Rose
  [SHEET_NAMES.CUSTOMERS]: '#0d9488',   // Teal
  [SHEET_NAMES.SUPPLIERS]: '#ea580c',   // Orange
  [SHEET_NAMES.RECIPES]: '#ec4899',     // Pink
  [SHEET_NAMES.PARTNERS]: '#059669',    // Green
  [SHEET_NAMES.LABOURERS]: '#d97706',   // Amber
  [SHEET_NAMES.PARTNER_WITHDRAWALS]: '#2563eb', // Blue
  [SHEET_NAMES.SALARY_PAYMENTS]: '#dc2626', // Red
  [SHEET_NAMES.ATTENDANCE]: '#8b5cf6'   // Violet
};

// Spreadsheet used by the current request. Set after the login is checked.
let activeSpreadsheet = null;

/**
 * Spreadsheet of the current request. Functions run by hand from the Apps
 * Script editor use the main sheet.
 */
function getSpreadsheet() {
  if (!activeSpreadsheet) activeSpreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  return activeSpreadsheet;
}

/* ============================================================================
 * Users, logins and sessions
 * ========================================================================== */

const ADMIN_ID = 'usr_admin';
const ROLE_ADMIN = 'Administrator';
const ROLE_USER = 'User';
const USER_PREFIX = 'user:';
const SESSION_DAYS = 30;
const MIN_PASSWORD_LENGTH = 6;
const HASH_ROUNDS = 500;
const MAX_LOGIN_FAILURES = 10;
const LOGIN_BLOCK_SECONDS = 600;
const SETUP_CODE_MINUTES = 30;
const MAX_PENDING_USERS = 50;
const MAX_SIGNUPS_PER_HOUR = 20;
const MAX_RESETS_PER_HOUR = 20;

/**
 * Error with a code the app understands:
 *  AUTH        sign in again      SHEET  no access to that sheet
 *  UNAVAILABLE try again later    (the app keeps unsynced changes for these three)
 *  SETUP       no administrator exists yet
 */
function codedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Run from the editor to create the administrator, or to reset a forgotten
 * admin login. It prints a one-time code to enter in the app at /admin?setup,
 * where the username and password are chosen.
 */
function setupAdmin() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SESSION_SECRET')) {
    props.setProperty('SESSION_SECRET', Utilities.getUuid() + Utilities.getUuid());
  }
  const code = Utilities.getUuid().slice(0, 8).toUpperCase();
  const salt = Utilities.getUuid();
  props.setProperty('SETUP_CODE', JSON.stringify({
    salt: salt, hash: hashPassword(code, salt), attempts: 0, expires: Date.now() + SETUP_CODE_MINUTES * 60000
  }));
  Logger.log('Setup code: ' + code.slice(0, 4) + '-' + code.slice(4));
  Logger.log('Open the app\'s address followed by /admin?setup and enter it within ' + SETUP_CODE_MINUTES + ' minutes.');
}

/** Uses the one-time code to create (or reset) the administrator, and signs in. */
function createAdministrator(payload) {
  const props = PropertiesService.getScriptProperties();
  const setup = JSON.parse(props.getProperty('SETUP_CODE') || 'null');
  if (!setup || Date.now() > setup.expires || setup.attempts >= MAX_LOGIN_FAILURES) {
    throw new Error('There is no active setup code. Run setupAdmin in Apps Script to get a new one.');
  }
  const code = String(payload.code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (hashPassword(code, setup.salt) !== setup.hash) {
    setup.attempts += 1;
    props.setProperty('SETUP_CODE', JSON.stringify(setup));
    throw new Error('That setup code is not correct.');
  }

  assertUsernameFree(payload.username, ADMIN_ID);
  const admin = readUser(ADMIN_ID) || {
    id: ADMIN_ID, name: 'Ashvo POS', role: ROLE_ADMIN, active: true, version: 0,
    createdAt: new Date().toISOString()
  };
  admin.username = String(payload.username).trim();
  setPassword(admin, payload.password);
  if (!admin.sheetId) admin.sheetId = prepareUserSheet(null, 'Ashvo POS Admin');
  writeUser(admin);
  props.deleteProperty('SETUP_CODE');
  return { token: createToken(admin), user: describeUser(admin) };
}

function readUser(id) {
  const raw = PropertiesService.getScriptProperties().getProperty(USER_PREFIX + id);
  return raw ? JSON.parse(raw) : null;
}

function writeUser(user) {
  PropertiesService.getScriptProperties().setProperty(USER_PREFIX + user.id, JSON.stringify(user));
}

function readAllUsers() {
  const all = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(all)
    .filter(key => key.indexOf(USER_PREFIX) === 0)
    .map(key => JSON.parse(all[key]))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

const usernameKey = (username) => String(username || '').trim().toLowerCase();

function assertUsernameFree(username, ownId) {
  if (!usernameKey(username)) throw new Error('Enter a username.');
  if (readAllUsers().some(u => u.id !== ownId && usernameKey(u.username) === usernameKey(username))) {
    throw new Error('That username is already taken.');
  }
}

/** The same inbox gives the same key: Gmail ignores capitals, dots and "+anything". */
function gmailKey(email) {
  const match = String(email || '').trim().toLowerCase().match(/^([a-z0-9.]+)(?:\+[^@\s]*)?@(?:gmail|googlemail)\.com$/);
  const inbox = match ? match[1].replace(/\./g, '') : '';
  return inbox ? inbox + '@gmail.com' : '';
}

/** Returns the address to store. Each Gmail account can have only one login. */
function claimGmail(email, ownId) {
  const key = gmailKey(email);
  if (!key || String(email).length > 100) throw new Error('Enter a Gmail address, like name@gmail.com.');
  if (readAllUsers().some(u => u.id !== ownId && gmailKey(u.email) === key)) {
    throw new Error('This Gmail already has an account. Each Gmail can have only one.');
  }
  return String(email).trim().toLowerCase();
}

function hashPassword(password, salt) {
  let digest = String(password);
  for (let i = 0; i < HASH_ROUNDS; i++) {
    digest = Utilities.base64Encode(Utilities.computeHmacSha256Signature(digest, salt));
  }
  return digest;
}

function saltAndHash(password) {
  if (String(password || '').length < MIN_PASSWORD_LENGTH) {
    throw new Error('Password must be at least ' + MIN_PASSWORD_LENGTH + ' characters.');
  }
  const salt = Utilities.getUuid();
  return { salt: salt, hash: hashPassword(password, salt) };
}

/** Puts a password in use and signs the user out everywhere (version is in each token). */
function applyPassword(user, saltedHash) {
  user.salt = saltedHash.salt;
  user.hash = saltedHash.hash;
  user.version = Number(user.version || 0) + 1;
  delete user.reset; // an older reset request must not replace this password later
}

function setPassword(user, password) {
  applyPassword(user, saltAndHash(password));
}

function signToken(body) {
  const secret = PropertiesService.getScriptProperties().getProperty('SESSION_SECRET');
  if (!secret) throw codedError('AUTH', 'Admin login is not set up yet. Run setupAdmin in Apps Script.');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, secret));
}

function createToken(user) {
  const body = Utilities.base64EncodeWebSafe(JSON.stringify({
    id: user.id, version: user.version, expires: Date.now() + SESSION_DAYS * 86400000
  }));
  return body + '.' + signToken(body);
}

function requireUser(token) {
  const expired = 'Your session has ended. Please sign in again.';
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || signToken(parts[0]) !== parts[1]) throw codedError('AUTH', expired);

  const claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  const user = readUser(claims.id);
  if (!user || !user.active || user.version !== claims.version || Date.now() > claims.expires) {
    throw codedError('AUTH', expired);
  }
  return user;
}

function requireAdmin(user) {
  if (user.role !== ROLE_ADMIN) throw new Error('Only the administrator can do this.');
}

const sheetUrlFor = (sheetId) => 'https://docs.google.com/spreadsheets/d/' + sheetId + '/edit';

function describeUser(user) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email || '',
    role: user.role,
    active: user.active,
    pending: Boolean(user.pending),
    resetRequestedAt: user.reset ? user.reset.requestedAt : null,
    createdAt: user.createdAt,
    sheet: user.sheetId
      ? { id: user.sheetId, url: sheetUrlFor(user.sheetId), isMain: user.sheetId === SPREADSHEET_ID }
      : null
  };
}

const loginFailuresKey = (username) =>
  'login-fail:' + Utilities.base64EncodeWebSafe(usernameKey(username)).slice(0, 200);

function loginUser(username, password) {
  const cache = CacheService.getScriptCache();
  const key = loginFailuresKey(username);
  const failures = Number(cache.get(key) || 0);
  if (failures >= MAX_LOGIN_FAILURES) throw new Error('Too many wrong attempts. Try again in 10 minutes.');

  const users = readAllUsers();
  if (!users.some(u => u.id === ADMIN_ID)) {
    throw codedError('SETUP', 'Create the administrator login first.');
  }
  const user = users.find(u => usernameKey(u.username) === usernameKey(username));
  if (!user || hashPassword(password, user.salt) !== user.hash) {
    cache.put(key, String(failures + 1), LOGIN_BLOCK_SECONDS);
    if (user && user.reset && hashPassword(password, user.reset.salt) === user.reset.hash) {
      throw new Error('Your new password is waiting for the administrator to approve it.');
    }
    throw new Error('Incorrect username or password');
  }
  if (user.pending) throw new Error('Your request is waiting for the administrator to approve it.');
  if (!user.active) throw new Error('This login is turned off. Contact your administrator.');
  cache.remove(key);
  return { token: createToken(user), user: describeUser(user) };
}

/** A user changes their own username/password. */
function changeOwnCredentials(user, payload) {
  if (hashPassword(payload.currentPassword, user.salt) !== user.hash) {
    throw new Error('Current password is incorrect');
  }
  assertUsernameFree(payload.username, user.id);
  user.username = String(payload.username).trim();
  if (payload.newPassword) setPassword(user, payload.newPassword);
  writeUser(user);
  return { token: createToken(user), user: describeUser(user) };
}

/** Adds missing tabs only. Tabs that already have content are left untouched. */
function addMissingTabs(ss) {
  Object.entries(SCHEMAS).forEach(([sheetName, headers]) => {
    const sheet = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      styleHeaderRow(sheet, headers.length, TAB_COLORS[sheetName]);
    }
  });
}

/** Create a new Google Sheet for a user, or link an existing one. Returns its ID. */
function prepareUserSheet(choice, name) {
  if (choice && choice.mode === 'link') {
    const text = String(choice.url || '').trim();
    const match = text.match(/\/d\/([\w-]{20,})/) || text.match(/^([\w-]{20,})$/);
    if (!match) throw new Error('Paste a full Google Sheet link.');
    let linked;
    try {
      linked = SpreadsheetApp.openById(match[1]);
    } catch (err) {
      throw new Error('Could not open that Google Sheet. Share it (as Editor) with the Google account that owns the Apps Script.');
    }
    addMissingTabs(linked);
    return linked.getId();
  }

  const created = SpreadsheetApp.create(name + ' - POS Database');
  created.setSpreadsheetTimeZone(Session.getScriptTimeZone());
  const blankTab = created.getSheets()[0];
  addMissingTabs(created);
  created.deleteSheet(blankTab);
  return created.getId();
}

function createUser(payload) {
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('Enter a name.');
  assertUsernameFree(payload.username, null);
  const user = {
    id: 'usr_' + Utilities.getUuid().slice(0, 13),
    username: String(payload.username).trim(),
    email: claimGmail(payload.email, null),
    name: name, role: ROLE_USER, active: true, version: 0,
    createdAt: new Date().toISOString()
  };
  setPassword(user, payload.password); // validates before a sheet is created
  user.sheetId = prepareUserSheet(payload.sheet, name);
  writeUser(user);
  return describeUser(user);
}

/**
 * Sign-up from the login screen (no login needed). It only stores a request:
 * no sheet is created and nobody can sign in until the administrator approves.
 */
function requestAccess(payload) {
  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('signups') || 0);
  const name = String(payload.name || '').trim();
  const username = String(payload.username || '').trim();
  const password = String(payload.password || '');
  if (!name) throw new Error('Enter a name.');
  if (name.length > 60 || username.length > 40 || password.length > 100) throw new Error('That name, username or password is too long.');
  assertUsernameFree(username, null);
  if (recent >= MAX_SIGNUPS_PER_HOUR || readAllUsers().filter(u => u.pending).length >= MAX_PENDING_USERS) {
    throw new Error('Too many new requests right now. Try again later or contact the administrator.');
  }

  const user = {
    id: 'usr_' + Utilities.getUuid().slice(0, 13),
    username: username, email: claimGmail(payload.email, null),
    name: name, role: ROLE_USER, active: false, pending: true, version: 0,
    createdAt: new Date().toISOString()
  };
  setPassword(user, password);
  writeUser(user);
  cache.put('signups', String(recent + 1), 3600);
  return { requested: true };
}

/**
 * "Forgot password?" on the login screen (no login needed). It only stores a
 * request: the old password keeps working until the administrator approves.
 */
function requestPasswordReset(payload) {
  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('resets') || 0);
  if (recent >= MAX_RESETS_PER_HOUR) {
    throw new Error('Too many requests right now. Try again later or contact the administrator.');
  }
  cache.put('resets', String(recent + 1), 3600);

  const password = String(payload.password || '');
  if (password.length > 100) throw new Error('That password is too long.');
  const user = readAllUsers().find(u => usernameKey(u.username) === usernameKey(payload.username));
  // The administrator uses setupAdmin instead.
  if (!user || user.id === ADMIN_ID) throw new Error('No company login has that username.');
  if (user.pending) throw new Error('Your request is waiting for the administrator to approve it.');
  if (!user.active) throw new Error('This login is turned off. Contact your administrator.');
  // Never replaced by a later request, which could come from someone else.
  if (user.reset) {
    throw new Error('A new password is already waiting for approval. If you did not ask for it, tell the administrator to reject it.');
  }
  user.reset = Object.assign(saltAndHash(password), { requestedAt: new Date().toISOString() });
  writeUser(user);
  return { requested: true };
}

/** Administrator accepts or rejects a requested new password. */
function answerPasswordReset(payload) {
  const user = readUser(payload.id);
  if (!user || !user.reset) throw new Error('This request was already handled.');
  if (payload.approve === true) {
    applyPassword(user, user.reset);
    CacheService.getScriptCache().remove(loginFailuresKey(user.username));
  } else {
    delete user.reset;
  }
  writeUser(user);
  return describeUser(user);
}

/** Administrator accepts a sign-up: the user gets a sheet and can sign in. */
function approveUser(payload) {
  const user = readUser(payload.id);
  if (!user || !user.pending) throw new Error('This request was already handled.');
  user.sheetId = prepareUserSheet(payload.sheet, user.name);
  user.active = true;
  delete user.pending;
  writeUser(user);
  return describeUser(user);
}

function updateUser(payload) {
  const user = readUser(payload.id);
  if (!user) throw new Error('User not found.');
  if (user.pending) throw new Error('Give this user access first.');
  const isAdmin = user.id === ADMIN_ID;
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('Enter a name.');
  assertUsernameFree(payload.username, user.id);
  if (isAdmin && (payload.active === false || payload.sheet || payload.password)) {
    throw new Error('Use "Change login" for the administrator password. The administrator cannot be turned off or moved to another sheet.');
  }

  // Logins made before Gmail was required may stay without one.
  if (payload.email !== undefined && (payload.email || user.email)) {
    user.email = claimGmail(payload.email, user.id);
  }
  user.name = name;
  user.username = String(payload.username).trim();
  if (payload.active !== undefined) user.active = Boolean(payload.active);
  if (payload.password) setPassword(user, payload.password);
  if (payload.sheet) user.sheetId = prepareUserSheet(payload.sheet, name);
  writeUser(user);
  return describeUser(user);
}

/** Removes the login only. The user's Google Sheet is never deleted. */
function deleteUser(id) {
  if (id === ADMIN_ID) throw new Error('The administrator cannot be deleted.');
  PropertiesService.getScriptProperties().deleteProperty(USER_PREFIX + id);
  return { deletedId: id };
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/** Handles login/user actions. Returns undefined for actions that work on a sheet. */
function handleAccountAction(action, payload, user) {
  switch (action) {
    case 'changeCredentials':
      return withLock(() => changeOwnCredentials(readUser(user.id), payload));
    case 'listUsers':
      requireAdmin(user);
      return readAllUsers().map(describeUser);
    case 'createUser':
      requireAdmin(user);
      return withLock(() => createUser(payload));
    case 'updateUser':
      requireAdmin(user);
      return withLock(() => updateUser(payload));
    case 'approveUser':
      requireAdmin(user);
      return withLock(() => approveUser(payload));
    case 'answerPasswordReset':
      requireAdmin(user);
      return withLock(() => answerPasswordReset(payload));
    case 'deleteUser':
      requireAdmin(user);
      return withLock(() => deleteUser(payload.id));
    default:
      return undefined;
  }
}

/**
 * Open the sheet named by the request, if this user may use it: their own, or
 * any user's sheet for the administrator.
 */
function openSheetFor(user, sheetId) {
  const allowed = sheetId && (sheetId === user.sheetId ||
    (user.role === ROLE_ADMIN && readAllUsers().some(u => u.sheetId === sheetId)));
  if (!allowed) throw codedError('SHEET', 'Your Google Sheet has changed. Please sign in again.');
  try {
    activeSpreadsheet = SpreadsheetApp.openById(sheetId);
  } catch (err) {
    throw codedError('UNAVAILABLE', 'Could not open the Google Sheet: ' + err.message);
  }
}

/**
 * Automated Cleanup: Removes unwanted legacy tabs and setups core 8 sheets
 */
function cleanupSheetDatabase() {
  const ss = getSpreadsheet();
  const deleted = [];

  // 1. Delete unwanted sheets
  UNWANTED_SHEETS.forEach(sheetName => {
    const sheet = ss.getSheetByName(sheetName);
    if (sheet && ss.getSheets().length > 1) {
      try {
        ss.deleteSheet(sheet);
        deleted.push(sheetName);
      } catch (err) {
        Logger.log('Could not delete ' + sheetName + ': ' + err.toString());
      }
    }
  });

  // 2. Setup/verify core 8 sheets
  const setupRes = setupSheets();

  return {
    status: 'success',
    deletedSheets: deleted,
    activeSheets: Object.values(SHEET_NAMES),
    setup: setupRes
  };
}

/**
 * Clear all data rows across all core sheets while preserving styled header rows
 */
function clearAllSheetData() {
  const ss = getSpreadsheet();
  const cleared = [];

  Object.values(SHEET_NAMES).forEach(sheetName => {
    const sheet = ss.getSheetByName(sheetName);
    if (sheet) {
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.deleteRows(2, lastRow - 1);
        cleared.push({ sheet: sheetName, rowsDeleted: lastRow - 1 });
      }
    }
  });

  return {
    status: 'success',
    message: 'All data rows cleared across all sheets',
    clearedSheets: cleared
  };
}

/**
 * Initialize / Rebuild core 8 sheets with styled headers and frozen top row
 */
function setupSheets() {
  const ss = getSpreadsheet();
  const created = [];
  const updated = [];

  Object.entries(SCHEMAS).forEach(([sheetName, headers]) => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.appendRow(headers);
      styleHeaderRow(sheet, headers.length, TAB_COLORS[sheetName]);
      created.push(sheetName);
    } else {
      const lastRow = sheet.getLastRow();
      if (lastRow === 0) {
        sheet.appendRow(headers);
        styleHeaderRow(sheet, headers.length, TAB_COLORS[sheetName]);
        created.push(sheetName);
      } else {
        // Update header row to ensure all required columns exist
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        styleHeaderRow(sheet, headers.length, TAB_COLORS[sheetName]);
        updated.push(sheetName);
      }
    }
  });

  return { status: 'success', createdSheets: created, updatedSheets: updated };
}

function styleHeaderRow(sheet, numCols, tabColor) {
  const headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#312e81'); // Dark modern indigo
  headerRange.setFontColor('#ffffff');
  headerRange.setHorizontalAlignment('center');
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 32);

  if (tabColor) {
    try {
      sheet.setTabColor(tabColor);
    } catch (e) {
      // Ignored if unsupported
    }
  }
}

/**
 * Handle GET Requests: only a connection check. Everything else needs a login
 * and goes through doPost.
 */
function doGet() {
  return createJSONResponse({
    status: 'success',
    message: 'Ashvo POS backend is connected.',
    serverTime: new Date().toISOString()
  });
}

/**
 * Handle POST Requests
 */
function doPost(e) {
  try {
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (err) {
        payload = e.parameter || {};
      }
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    const action = payload.action;
    const data = payload.data || {};
    let result = null;

    if (action === 'login') {
      return createJSONResponse({ status: 'success', data: loginUser(payload.username, payload.password) });
    }
    if (action === 'createAdministrator') {
      return createJSONResponse({ status: 'success', data: withLock(() => createAdministrator(payload)) });
    }

    if (action === 'requestAccess') {
      return createJSONResponse({ status: 'success', data: withLock(() => requestAccess(payload)) });
    }
    if (action === 'requestPasswordReset') {
      return createJSONResponse({ status: 'success', data: withLock(() => requestPasswordReset(payload)) });
    }

    const user = requireUser(payload.token);
    const accountResult = handleAccountAction(action, payload, user);
    if (accountResult !== undefined) {
      return createJSONResponse({ status: 'success', data: accountResult });
    }

    openSheetFor(user, payload.sheetId);

    switch (action) {
      case 'getAllData':
        result = getAllDatabaseData();
        break;
      case 'getTransactions':
        result = getSheetData(SHEET_NAMES.TRANSACTIONS);
        break;
      case 'getDashboardMetrics':
        result = calculateDashboardMetrics();
        break;
      case 'setupSheets':
      case 'rebuildAllTabs':
        result = setupSheets();
        break;
      case 'cleanupDatabase':
        result = cleanupSheetDatabase();
        break;
      case 'clearAllData':
      case 'purgeAllData':
        result = clearAllSheetData();
        break;
      case 'recordSale':
        result = recordSaleEntry(data);
        break;
      case 'recordPurchase':
        result = recordPurchaseEntry(data);
        break;
      case 'adjustStock':
        result = adjustStockEntry(data);
        break;
      case 'recordExpense':
        result = recordExpenseEntry(data);
        break;
      case 'recordCustomerPayment':
        result = recordCustomerPayment(data);
        break;
      case 'recordSupplierPayment':
        result = recordSupplierPayment(data);
        break;
      case 'saveRow':
        result = saveOrUpdateRow(payload.sheetName, data);
        break;
      case 'deleteRow':
        result = deleteRowById(payload.sheetName, payload.id || (payload.data && (payload.data.id || payload.data.code)) || data.id || data.code || data.key || data.invoiceNumber || data.purchaseNumber);
        break;
      default:
        return createJSONResponse({ status: 'error', message: 'Unknown POST action: ' + action });
    }

    return createJSONResponse({ status: 'success', data: result });
  } catch (error) {
    return createJSONResponse({ status: 'error', code: error.code || '', message: error.message || String(error) });
  }
}

/**
 * Helper: Append financial entry to master 'Transactions' sheet
 */
function logTransaction(tx) {
  try {
    const ss = getSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet) {
      setupSheets();
      sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    }

    const row = [
      tx.id || 'TXN-' + Date.now(),
      tx.date || new Date().toISOString(),
      tx.flow || 'IN', // 'IN' or 'OUT'
      tx.type || 'Sale',
      tx.partyName || 'Walk-in',
      tx.reference || '',
      Number(tx.amount || 0),
      tx.paymentMethod || 'Cash',
      tx.notes || ''
    ];

    sheet.appendRow(row);
  } catch (err) {
    Logger.log('Error logging transaction: ' + err.toString());
  }
}

/**
 * Record Sale with Clean Single-Row Items Summary & Auto Stock Deduction
 */
function convertRecipeQty(qty, fromUnit, toUnit) {
  const f = String(fromUnit || '').trim().toLowerCase();
  const t = String(toUnit || '').trim().toLowerCase();
  if (f === t) return Number(qty || 0);
  if ((f === 'g' || f === 'gram' || f === 'grams') && (t === 'kg' || t === 'kilogram' || t === 'kilograms')) {
    return Number(qty || 0) / 1000;
  }
  if ((f === 'kg' || f === 'kilogram' || f === 'kilograms') && (t === 'g' || t === 'gram' || t === 'grams')) {
    return Number(qty || 0) * 1000;
  }
  if ((f === 'ml' || f === 'millilitre' || f === 'millilitres') && (t === 'ltr' || t === 'liter' || t === 'litres')) {
    return Number(qty || 0) / 1000;
  }
  if ((f === 'ltr' || f === 'liter' || f === 'litres') && (t === 'ml' || t === 'millilitre' || t === 'millilitres')) {
    return Number(qty || 0) * 1000;
  }
  return Number(qty || 0);
}

function recordSaleEntry(saleData) {
  const ss = getSpreadsheet();
  let salesSheet = ss.getSheetByName(SHEET_NAMES.SALES);
  let productsSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  let customersSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS);

  if (!salesSheet) {
    setupSheets();
    salesSheet = ss.getSheetByName(SHEET_NAMES.SALES);
    productsSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
    customersSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS);
  }

  const invoiceNum = saleData.invoiceNumber || 'INV-' + Date.now();
  const date = saleData.date || new Date().toISOString();
  const items = saleData.items || [];

  // Create clean readable items summary e.g. "2x Chicken Shawarma, 1x Mojito"
  const itemsSummary = items.map(i => `${i.quantity}x ${i.productName || i.name}`).join(', ');

  // 1. Append Sale Row
  salesSheet.appendRow([
    invoiceNum,
    date,
    saleData.customerName || 'Walk-in Customer',
    itemsSummary,
    Number(saleData.subtotal || saleData.totalAmount || 0),
    Number(saleData.discount || 0),
    Number(saleData.taxAmount || 0),
    Number(saleData.totalAmount || 0),
    saleData.paymentMethod || 'Cash',
    'Completed'
  ]);

  // 2. Automatically Deduct Raw Materials (Recipe BOM) or Fallback to Product Stock
  if (items.length > 0) {
    const recipesData = getSheetData(SHEET_NAMES.RECIPES);
    const rawMaterialsSheet = ss.getSheetByName(SHEET_NAMES.RAW_MATERIALS);
    const rawMaterialsData = rawMaterialsSheet ? getSheetData(SHEET_NAMES.RAW_MATERIALS) : [];
    const rmStockColIdx = SCHEMAS[SHEET_NAMES.RAW_MATERIALS].indexOf('currentStock') + 1;

    items.forEach(item => {
      const pCode = String(item.productCode || item.code || '');
      const pName = String(item.productName || item.name || '').toLowerCase();
      const itemQty = Number(item.quantity || 1);

      const matchedRecipeIngredients = recipesData.filter(r => 
        (pCode && String(r.productCode) === pCode) || 
        (pName && String(r.productName || '').toLowerCase() === pName)
      );

      if (matchedRecipeIngredients.length > 0 && rawMaterialsSheet && rmStockColIdx > 0) {
        // Deduct raw materials based on Recipe BOM
        matchedRecipeIngredients.forEach(ing => {
          const rmIdx = rawMaterialsData.findIndex(rm => 
            String(rm.id) === String(ing.rawMaterialId) || 
            String(rm.name).toLowerCase() === String(ing.rawMaterialName).toLowerCase()
          );
          if (rmIdx !== -1) {
            const rm = rawMaterialsData[rmIdx];
            const deductionPerUnit = convertRecipeQty(ing.quantity, ing.unit, rm.unit);
            const totalDeduction = deductionPerUnit * itemQty;
            const currentStock = Number(rm.currentStock || 0);
            const newStock = Math.max(0, currentStock - totalDeduction);
            rawMaterialsSheet.getRange(rmIdx + 2, rmStockColIdx).setValue(Number(newStock.toFixed(4)));
            rawMaterialsData[rmIdx].currentStock = newStock;
          }
        });
      } else if (productsSheet) {
        // Fallback: direct product stock deduction
        const productsData = getSheetData(SHEET_NAMES.PRODUCTS);
        const prodHeaders = SCHEMAS[SHEET_NAMES.PRODUCTS];
        const stockColIdx = prodHeaders.indexOf('currentStock') + 1;
        if (stockColIdx > 0) {
          const prodIndex = productsData.findIndex(p => 
            (pCode && String(p.code) === pCode) || 
            String(p.name).toLowerCase() === pName
          );
          if (prodIndex !== -1) {
            const currentStock = Number(productsData[prodIndex].currentStock || 0);
            const newStock = Math.max(0, currentStock - itemQty);
            productsSheet.getRange(prodIndex + 2, stockColIdx).setValue(newStock);
          }
        }
      }
    });
  }

  // 3. Update Customer Balance if Credit sale
  if (saleData.customerId && saleData.customerId !== 'WALKIN' && saleData.paymentMethod === 'Credit' && customersSheet) {
    const customersData = getSheetData(SHEET_NAMES.CUSTOMERS);
    const custIndex = customersData.findIndex(c => String(c.id) === String(saleData.customerId));
    if (custIndex !== -1) {
      const currentBal = Number(customersData[custIndex].outstandingBalance) || 0;
      const newBal = currentBal + Number(saleData.totalAmount || 0);
      customersSheet.getRange(custIndex + 2, 5).setValue(newBal); // Column 5 = outstandingBalance
    }
  }

  // 4. Log to Transactions Master Ledger
  logTransaction({
    id: 'TXN-' + Date.now(),
    date: date,
    flow: 'IN',
    type: 'Sale',
    partyName: saleData.customerName || 'Walk-in Customer',
    reference: invoiceNum,
    amount: Number(saleData.totalAmount || 0),
    paymentMethod: saleData.paymentMethod || 'Cash',
    notes: itemsSummary
  });

  return { invoiceNumber: invoiceNum, status: 'Success' };
}

/**
 * Record Purchase Restocking for Raw Materials and/or Products
 */
function recordPurchaseEntry(purchaseData) {
  const ss = getSpreadsheet();
  let purchasesSheet = ss.getSheetByName(SHEET_NAMES.PURCHASES);
  let rawMaterialsSheet = ss.getSheetByName(SHEET_NAMES.RAW_MATERIALS);
  let productsSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  let suppliersSheet = ss.getSheetByName(SHEET_NAMES.SUPPLIERS);

  if (!purchasesSheet) {
    setupSheets();
    purchasesSheet = ss.getSheetByName(SHEET_NAMES.PURCHASES);
    rawMaterialsSheet = ss.getSheetByName(SHEET_NAMES.RAW_MATERIALS);
    productsSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
    suppliersSheet = ss.getSheetByName(SHEET_NAMES.SUPPLIERS);
  }

  const purchaseNum = purchaseData.purchaseNumber || purchaseData.materialNumber || purchaseData.id || 'PUR-' + Date.now().toString().slice(-6);
  const date = purchaseData.date || new Date().toISOString().split('T')[0];
  const items = purchaseData.items || [];
  const itemsSummary = items.length > 0 
    ? items.map(i => `${i.quantity} ${i.rawMaterialName || i.name}`).join(', ')
    : (purchaseData.notes || 'Restocking');

  const totalAmount = Number(purchaseData.totalAmount || 0);
  const amountPaid = Number(purchaseData.amountPaid !== undefined ? purchaseData.amountPaid : purchaseData.totalAmount) || 0;

  // 1. Append Purchase Row
  purchasesSheet.appendRow([
    purchaseNum,
    date,
    purchaseData.supplierName || 'Supplier',
    itemsSummary,
    totalAmount,
    amountPaid,
    purchaseData.paymentStatus || 'Paid',
    purchaseData.paymentMethod || 'Bank Transfer',
    purchaseData.notes || ''
  ]);

  // 2. Restock Raw Materials Stock directly
  if (items.length > 0 && rawMaterialsSheet) {
    const rawMaterialsData = getSheetData(SHEET_NAMES.RAW_MATERIALS);
    items.forEach(item => {
      const rmIndex = rawMaterialsData.findIndex(rm => 
        String(rm.id) === String(item.rawMaterialId || item.id) ||
        String(rm.name).toLowerCase() === String(item.rawMaterialName || item.name).toLowerCase()
      );
      if (rmIndex !== -1) {
        const currentStock = Number(rawMaterialsData[rmIndex].currentStock) || 0;
        const newStock = currentStock + Number(item.quantity || 0);
        rawMaterialsSheet.getRange(rmIndex + 2, 4).setValue(newStock); // Column 4 = currentStock
        if (item.unitPrice) {
          rawMaterialsSheet.getRange(rmIndex + 2, 6).setValue(Number(item.unitPrice)); // Column 6 = costPrice
        }
      }
    });
  }

  // 3. Restock Products Stock directly (if product restocked)
  if (items.length > 0 && productsSheet) {
    const productsData = getSheetData(SHEET_NAMES.PRODUCTS);
    const prodHeaders = SCHEMAS[SHEET_NAMES.PRODUCTS];
    const stockColIdx = prodHeaders.indexOf('currentStock') + 1;
    const costColIdx = prodHeaders.indexOf('costPrice') + 1;

    if (stockColIdx > 0) {
      items.forEach(item => {
        const prodIndex = productsData.findIndex(p => 
          String(p.code) === String(item.code || item.id || item.rawMaterialId) ||
          String(p.name).toLowerCase() === String(item.name || item.rawMaterialName).toLowerCase()
        );
        if (prodIndex !== -1) {
          const currentStock = Number(productsData[prodIndex].currentStock) || 0;
          const newStock = currentStock + Number(item.quantity || 0);
          productsSheet.getRange(prodIndex + 2, stockColIdx).setValue(newStock);
          if (item.unitPrice && costColIdx > 0) {
            productsSheet.getRange(prodIndex + 2, costColIdx).setValue(Number(item.unitPrice));
          }
        }
      });
    }
  }

  // 4. Update Supplier Balance if Due
  if (purchaseData.supplierId && suppliersSheet && (purchaseData.paymentStatus === 'Partial' || purchaseData.paymentStatus === 'Due')) {
    const suppliersData = getSheetData(SHEET_NAMES.SUPPLIERS);
    const supIndex = suppliersData.findIndex(s => String(s.id) === String(purchaseData.supplierId));
    if (supIndex !== -1) {
      const currentBal = Number(suppliersData[supIndex].outstandingBalance) || 0;
      const due = totalAmount - amountPaid;
      suppliersSheet.getRange(supIndex + 2, 5).setValue(currentBal + due); // Column 5 = outstandingBalance
    }
  }

  // 5. Log to Transactions
  logTransaction({
    id: 'TXN-' + Date.now(),
    date: date,
    flow: 'OUT',
    type: 'Purchase',
    partyName: purchaseData.supplierName || 'Supplier',
    reference: purchaseNum,
    amount: amountPaid,
    paymentMethod: purchaseData.paymentMethod || 'Bank Transfer',
    notes: itemsSummary
  });

  return { purchaseNumber: purchaseNum, status: 'Success' };
}

/**
 * Direct Stock Adjustment (Add, Deduct, or Set Stock for Products or Raw Materials)
 */
function adjustStockEntry(data) {
  const ss = getSpreadsheet();
  const { itemId, delta, newStock, type, notes } = data;

  // 1. Try Products sheet
  if (type === 'product' || !type) {
    const sheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
    if (sheet) {
      const prodData = getSheetData(SHEET_NAMES.PRODUCTS);
      const idx = prodData.findIndex(p => String(p.code) === String(itemId) || String(p.id) === String(itemId));
      if (idx !== -1) {
        const colIdx = SCHEMAS[SHEET_NAMES.PRODUCTS].indexOf('currentStock') + 1;
        const current = Number(prodData[idx].currentStock || 0);
        const updated = newStock !== undefined ? Number(newStock) : Math.max(0, current + Number(delta || 0));
        sheet.getRange(idx + 2, colIdx).setValue(updated);
        return { success: true, item: prodData[idx].name, newStock: updated, sheet: SHEET_NAMES.PRODUCTS };
      }
    }
  }

  // 2. Try Raw Materials sheet
  const rmSheet = ss.getSheetByName(SHEET_NAMES.RAW_MATERIALS);
  if (rmSheet) {
    const rmData = getSheetData(SHEET_NAMES.RAW_MATERIALS);
    const idx = rmData.findIndex(rm => String(rm.id) === String(itemId) || String(rm.code) === String(itemId));
    if (idx !== -1) {
      const colIdx = SCHEMAS[SHEET_NAMES.RAW_MATERIALS].indexOf('currentStock') + 1;
      const current = Number(rmData[idx].currentStock || 0);
      const updated = newStock !== undefined ? Number(newStock) : Math.max(0, current + Number(delta || 0));
      rmSheet.getRange(idx + 2, colIdx).setValue(updated);
      return { success: true, item: rmData[idx].name, newStock: updated, sheet: SHEET_NAMES.RAW_MATERIALS };
    }
  }

  return { success: false, message: 'Item not found in Products or Raw Materials' };
}

/**
 * Record Operational Expense
 */
function recordExpenseEntry(expenseData) {
  const ss = getSpreadsheet();
  let expensesSheet = ss.getSheetByName(SHEET_NAMES.EXPENSES);
  if (!expensesSheet) {
    setupSheets();
    expensesSheet = ss.getSheetByName(SHEET_NAMES.EXPENSES);
  }

  const expId = expenseData.id || 'EXP-' + Date.now().toString().slice(-6);
  const date = expenseData.date || new Date().toISOString().split('T')[0];
  const amount = Number(expenseData.amount || 0);

  // 1. Append Expense Row
  expensesSheet.appendRow([
    expId,
    date,
    expenseData.category || 'Kitchen Gas',
    amount,
    expenseData.paymentMethod || 'Cash',
    expenseData.description || ''
  ]);

  // 2. Log to Transactions
  logTransaction({
    id: 'TXN-' + Date.now(),
    date: date,
    flow: 'OUT',
    type: 'Expense',
    partyName: expenseData.category || 'Overhead',
    reference: expId,
    amount: amount,
    paymentMethod: expenseData.paymentMethod || 'Cash',
    notes: expenseData.description || ''
  });

  return { id: expId, status: 'Success' };
}

/**
 * Record Customer Payment Settlement
 */
function recordCustomerPayment(data) {
  const { customerId, amount, paymentMethod } = data;
  const ss = getSpreadsheet();
  const customersSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS);
  const customersData = getSheetData(SHEET_NAMES.CUSTOMERS);

  const custIndex = customersData.findIndex(c => String(c.id) === String(customerId));
  if (custIndex !== -1 && customersSheet) {
    const cust = customersData[custIndex];
    const currentBal = Number(cust.outstandingBalance) || 0;
    const newBal = Math.max(0, currentBal - Number(amount));
    customersSheet.getRange(custIndex + 2, 5).setValue(newBal); // Column 5 = outstandingBalance

    logTransaction({
      id: 'TXN-' + Date.now(),
      date: new Date().toISOString(),
      flow: 'IN',
      type: 'Customer Settlement',
      partyName: cust.name,
      reference: 'CUST-' + customerId,
      amount: Number(amount),
      paymentMethod: paymentMethod || 'Cash',
      notes: 'Customer debt payment'
    });

    return { success: true, newBalance: newBal };
  }
  return { success: false, message: 'Customer not found' };
}

/**
 * Record Supplier Settlement
 */
function recordSupplierPayment(data) {
  const { supplierId, amount, paymentMethod } = data;
  const ss = getSpreadsheet();
  const suppliersSheet = ss.getSheetByName(SHEET_NAMES.SUPPLIERS);
  const suppliersData = getSheetData(SHEET_NAMES.SUPPLIERS);

  const supIndex = suppliersData.findIndex(s => String(s.id) === String(supplierId));
  if (supIndex !== -1 && suppliersSheet) {
    const sup = suppliersData[supIndex];
    const currentBal = Number(sup.outstandingBalance) || 0;
    const newBal = Math.max(0, currentBal - Number(amount));
    suppliersSheet.getRange(supIndex + 2, 5).setValue(newBal); // Column 5 = outstandingBalance

    logTransaction({
      id: 'TXN-' + Date.now(),
      date: new Date().toISOString(),
      flow: 'OUT',
      type: 'Supplier Settlement',
      partyName: sup.name,
      reference: 'SUP-' + supplierId,
      amount: Number(amount),
      paymentMethod: paymentMethod || 'Bank Transfer',
      notes: 'Vendor bill settlement'
    });

    return { success: true, newBalance: newBal };
  }
  return { success: false, message: 'Supplier not found' };
}

/**
 * Generic Read Rows
 */
function getSheetData(sheetName) {
  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return [];

    const values = sheet.getDataRange().getValues();
    if (values.length <= 1) return [];

    const headers = values[0];
    const rows = values.slice(1);

    return rows.map(row => {
      const obj = {};
      headers.forEach((header, i) => {
        if (header) obj[header] = row[i] !== undefined ? row[i] : '';
      });
      return obj;
    });
  } catch (err) {
    Logger.log('Error reading sheet ' + sheetName + ': ' + err.toString());
    return [];
  }
}

/**
 * Generic Save/Update Row
 */
function saveOrUpdateRow(sheetName, rowData) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    setupSheets();
    sheet = ss.getSheetByName(sheetName);
  }

  const headers = SCHEMAS[sheetName] || sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idKey = rowData.code ? 'code' : (rowData.invoiceNumber ? 'invoiceNumber' : (rowData.purchaseNumber ? 'purchaseNumber' : 'id'));

  if (!rowData[idKey]) {
    rowData[idKey] = sheetName.slice(0, 3).toUpperCase() + '-' + Date.now().toString().slice(-6);
  }

  const existingData = getSheetData(sheetName);
  const rowIndex = existingData.findIndex(item => String(item[idKey]) === String(rowData[idKey]));
  const rowArray = headers.map(h => rowData[h] !== undefined ? rowData[h] : '');

  if (rowIndex !== -1) {
    sheet.getRange(rowIndex + 2, 1, 1, rowArray.length).setValues([rowArray]);
  } else {
    sheet.appendRow(rowArray);
  }

  return rowData;
}

/**
 * Generic Delete Row
 */
function deleteRowById(sheetName, id) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { success: false, message: 'Sheet not found' };

  const existingData = getSheetData(sheetName);
  const rowIndex = existingData.findIndex(item => 
    String(item.id) === String(id) || 
    String(item.code) === String(id) ||
    String(item.invoiceNumber) === String(id) ||
    String(item.purchaseNumber) === String(id)
  );

  if (rowIndex !== -1) {
    sheet.deleteRow(rowIndex + 2);
    return { success: true, deletedId: id };
  }

  return { success: false, message: 'Record not found' };
}

/**
 * Dashboard KPIs Calculation
 */
function calculateDashboardMetrics() {
  const sales = getSheetData(SHEET_NAMES.SALES);
  const purchases = getSheetData(SHEET_NAMES.PURCHASES);
  const expenses = getSheetData(SHEET_NAMES.EXPENSES);
  const customers = getSheetData(SHEET_NAMES.CUSTOMERS);
  const rawMaterials = getSheetData(SHEET_NAMES.RAW_MATERIALS);
  const products = getSheetData(SHEET_NAMES.PRODUCTS);

  const todayStr = new Date().toISOString().split('T')[0];

  const todaySales = sales
    .filter(s => String(s.date).startsWith(todayStr))
    .reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);

  const totalSales = sales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
  const todayPurchases = purchases
    .filter(p => String(p.date).startsWith(todayStr))
    .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);

  const totalPurchases = purchases.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const netProfit = totalSales - totalPurchases - totalExpenses;
  const outstandingReceivables = customers.reduce((sum, c) => sum + Number(c.outstandingBalance || 0), 0);
  
  const lowStockRaw = rawMaterials.filter(rm => Number(rm.currentStock || 0) <= Number(rm.minStock || 0)).length;
  const lowStockProd = products.filter(p => p.currentStock !== undefined && p.currentStock !== '' && Number(p.currentStock) <= Number(p.minStock || 0)).length;
  const lowStockCount = lowStockRaw + lowStockProd;

  return {
    todaySales: todaySales,
    totalSales: totalSales,
    todayPurchases: todayPurchases,
    totalPurchases: totalPurchases,
    totalExpenses: totalExpenses,
    grossProfit: totalSales - totalPurchases,
    netProfit: netProfit,
    outstandingReceivables: outstandingReceivables,
    lowStockCount: lowStockCount,
    salesCount: sales.length,
    purchasesCount: purchases.length
  };
}

/**
 * Hydrate complete database
 */
function getAllDatabaseData() {
  return {
    transactions: getSheetData(SHEET_NAMES.TRANSACTIONS),
    sales: getSheetData(SHEET_NAMES.SALES),
    products: getSheetData(SHEET_NAMES.PRODUCTS),
    rawMaterials: getSheetData(SHEET_NAMES.RAW_MATERIALS),
    purchases: getSheetData(SHEET_NAMES.PURCHASES),
    expenses: getSheetData(SHEET_NAMES.EXPENSES),
    customers: getSheetData(SHEET_NAMES.CUSTOMERS),
    suppliers: getSheetData(SHEET_NAMES.SUPPLIERS),
    recipes: getSheetData(SHEET_NAMES.RECIPES),
    partners: getSheetData(SHEET_NAMES.PARTNERS),
    labourers: getSheetData(SHEET_NAMES.LABOURERS),
    partnerWithdrawals: getSheetData(SHEET_NAMES.PARTNER_WITHDRAWALS),
    salaryPayments: getSheetData(SHEET_NAMES.SALARY_PAYMENTS),
    attendance: getSheetData(SHEET_NAMES.ATTENDANCE)
  };
}

function createJSONResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
