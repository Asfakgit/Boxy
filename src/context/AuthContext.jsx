import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { accountRequest, createStore, onAccessLost } from '../services/apiService';
import { IS_ADMIN_AREA, goToAdminArea, goToCompanyArea } from '../utils/area';
import { isNative } from '../utils/nativeBridge';

const AuthContext = createContext();

// Separate sessions, so the admin page and a company can be open side by side.
const COMPANY_SESSION_KEY = 'boxy_session_v3';
const ADMIN_SESSION_KEY = 'boxy_admin_session_v1';
const SESSION_STORAGE_KEY = IS_ADMIN_AREA ? ADMIN_SESSION_KEY : COMPANY_SESSION_KEY;
const ADMIN_UNLOCK_KEY = 'boxy_admin_unlock_v1';

/**
 * Session: { token, user, ownSheet, sheet }
 * `sheet` is the Google Sheet in use. It differs from `ownSheet` only while the
 * administrator is looking at another user's data.
 * Usernames and passwords are checked by the Apps Script, never on the device.
 */
const createSession = ({ token, user }) => {
  const ownSheet = { ...user.sheet, ownerName: user.name };
  return { token, user, ownSheet, sheet: ownSheet };
};

const isAdministratorSession = (session) => session.user?.role === 'Administrator';

const belongsInThisArea = (session) => isAdministratorSession(session) === IS_ADMIN_AREA;

/** The administrator works in the admin area, everyone else in the company area. */
const continueInOtherArea = (session) => {
  const key = IS_ADMIN_AREA ? COMPANY_SESSION_KEY : ADMIN_SESSION_KEY;
  localStorage.setItem(key, JSON.stringify({ ...session, sheet: session.ownSheet }));
  if (IS_ADMIN_AREA) goToCompanyArea();
  else goToAdminArea();
};

const readSession = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY));
    if (!saved?.token || !saved.sheet?.id) {
      // The phone app always starts in the company area and has no second tab.
      if (!IS_ADMIN_AREA && isNative() && localStorage.getItem(ADMIN_SESSION_KEY)) goToAdminArea();
      return null;
    }
    if (!belongsInThisArea(saved)) {
      localStorage.removeItem(SESSION_STORAGE_KEY); // saved before the areas were split
      continueInOtherArea(saved);
      return null;
    }
    return saved;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(readSession);
  const [notice, setNotice] = useState('');
  const store = useMemo(() => createStore(session), [session]);

  const saveSession = useCallback((next) => {
    if (next) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(next);
  }, []);

  // Reports, Settings etc. are open to the administrator without the extra password.
  const unlockAdminMenu = () => {
    try { sessionStorage.setItem(ADMIN_UNLOCK_KEY, JSON.stringify({ lastActivity: Date.now() })); } catch { /* storage blocked */ }
  };
  // The next person to sign in must unlock Admin themselves.
  const relockAdmin = () => {
    try { sessionStorage.removeItem(ADMIN_UNLOCK_KEY); } catch { /* storage blocked */ }
  };

  /** Check the login with the server. Pass the result to startSession(). */
  const authenticate = useCallback(async (username, password) => {
    try {
      return { success: true, session: createSession(await accountRequest('login', { username, password })) };
    } catch (err) {
      return { success: false, error: err.message, needsSetup: err.code === 'SETUP' };
    }
  }, []);

  /** First-time setup or admin password reset, using the code from setupAdmin. */
  const createAdministrator = async (code, username, password) => {
    try {
      return { success: true, session: createSession(await accountRequest('createAdministrator', { code, username, password })) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  /** Registration or a forgotten password. The administrator has to approve it. */
  const sendAccountRequest = async (action, payload) => {
    try {
      await accountRequest(action, payload);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const startSession = useCallback((next) => {
    relockAdmin();
    if (!belongsInThisArea(next)) {
      continueInOtherArea(next);
      return;
    }
    setNotice('');
    saveSession(next);
  }, [saveSession]);

  const logout = useCallback(() => {
    relockAdmin();
    saveSession(null);
  }, [saveSession]);

  // The server ended the session: password changed, login turned off, sheet
  // moved. Unsynced changes stay queued on the device for that sheet.
  useEffect(() => onAccessLost((code, token, message) => {
    if (!session || token !== session.token) return;
    if (code === 'SHEET' && session.sheet.id !== session.ownSheet.id) {
      saveSession({ ...session, sheet: session.ownSheet });
      return;
    }
    setNotice(message);
    logout();
  }), [session, saveSession, logout]);

  const changeCredentials = async (currentPassword, username, newPassword) => {
    try {
      const result = await accountRequest('changeCredentials', { currentPassword, username, newPassword }, session.token);
      saveSession({ ...session, token: result.token, user: result.user });
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const token = session?.token;
  const manageUsers = useCallback((action, payload) => accountRequest(action, payload, token), [token]);

  /** Administrator only (the server checks): work in another user's sheet. */
  const openUserSheet = (user) => {
    unlockAdminMenu();
    saveSession({ ...session, sheet: { ...user.sheet, ownerName: user.name } });
  };
  const returnToOwnSheet = () => {
    relockAdmin();
    saveSession({ ...session, sheet: session.ownSheet });
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser: session?.user || null,
        isAuthenticated: Boolean(session),
        activeSheet: session?.sheet || null,
        isViewingOtherSheet: Boolean(session) && session.sheet.id !== session.ownSheet.id,
        store,
        notice,
        authenticate,
        createAdministrator,
        sendAccountRequest,
        startSession,
        logout,
        changeCredentials,
        manageUsers,
        openUserSheet,
        returnToOwnSheet
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
