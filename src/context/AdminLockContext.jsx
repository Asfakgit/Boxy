import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
/**
 * Admin lock.
 * The password comes from VITE_ADMIN_PASSWORD in .env. Note: Vite copies VITE_
 * values into the built app, so this keeps staff out of admin screens but is
 * not hidden from someone who inspects the app files.
 * Once unlocked, Admin stays open while the person is using the app and locks
 * again after 10 minutes without activity. The unlock lasts only for this app
 * session (sessionStorage), never across restarts.
 */

const ADMIN_PASSWORD = import.meta.env.VITE_ADMIN_PASSWORD || '';
const MAX_ATTEMPTS = 5;
const BLOCK_MS = 5 * 60 * 1000;
const ADMIN_IDLE_LIMIT_MS = 10 * 60 * 1000;
const STORAGE_KEY = 'boxy_admin_unlock_v1';
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
const ACTIVITY_THROTTLE_MS = 5000;
const CHECK_EVERY_MS = 15000;

const AdminLockContext = createContext(null);

const readSavedActivity = () => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const last = raw ? Number(JSON.parse(raw).lastActivity) : 0;
    return last && Date.now() - last < ADMIN_IDLE_LIMIT_MS ? last : 0;
  } catch {
    return 0;
  }
};

const saveActivity = (lastActivity) => {
  try {
    if (lastActivity) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ lastActivity }));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch { /* storage unavailable: unlock just won't survive a reload */ }
};

export const AdminLockProvider = ({ children }) => {
  const [isUnlocked, setIsUnlocked] = useState(() => readSavedActivity() > 0);
  const lastActivityRef = useRef(readSavedActivity());
  // Pending unlock requests (e.g. opening an admin page from a link) wait here.
  const [promptOpen, setPromptOpen] = useState(false);
  const afterUnlockRef = useRef(null);

  const lock = useCallback(() => {
    lastActivityRef.current = 0;
    saveActivity(0);
    setIsUnlocked(false);
  }, []);

  const markActive = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    saveActivity(now);
  }, []);

  const failedRef = useRef({ count: 0, blockedUntil: 0 });

  const unlock = useCallback(async (password) => {
    if (!ADMIN_PASSWORD) {
      return { success: false, error: 'Admin password is not set. Add VITE_ADMIN_PASSWORD to the .env file and rebuild the app.' };
    }
    if (!password) return { success: false, error: 'Enter the admin password.' };

    const failed = failedRef.current;
    if (Date.now() < failed.blockedUntil) {
      return { success: false, error: 'Too many wrong attempts. Try again in a few minutes.' };
    }

    if (password !== ADMIN_PASSWORD) {
      failed.count += 1;
      if (failed.count >= MAX_ATTEMPTS) {
        failed.count = 0;
        failed.blockedUntil = Date.now() + BLOCK_MS;
        return { success: false, error: 'Too many wrong attempts. Try again in 5 minutes.' };
      }
      return { success: false, error: 'Incorrect admin password' };
    }

    failedRef.current = { count: 0, blockedUntil: 0 };
    markActive();
    setIsUnlocked(true);
    return { success: true };
  }, [markActive]);

  // Track activity and lock after 10 idle minutes.
  useEffect(() => {
    if (!isUnlocked) return undefined;

    let lastWrite = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite < ACTIVITY_THROTTLE_MS) return;
      lastWrite = now;
      markActive();
    };
    const checkIdle = () => {
      if (Date.now() - lastActivityRef.current >= ADMIN_IDLE_LIMIT_MS) lock();
    };
    // Timers pause while a phone sleeps, so also check the moment the app comes back.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkIdle();
    };

    ACTIVITY_EVENTS.forEach(evt => window.addEventListener(evt, onActivity, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(checkIdle, CHECK_EVERY_MS);
    checkIdle();

    return () => {
      ACTIVITY_EVENTS.forEach(evt => window.removeEventListener(evt, onActivity, { capture: true }));
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [isUnlocked, lock, markActive]);

  /** Ask for the password, then run `onUnlocked` (runs right away if already unlocked). */
  const requestUnlock = useCallback((onUnlocked) => {
    if (isUnlocked) {
      onUnlocked?.();
      return;
    }
    afterUnlockRef.current = onUnlocked || null;
    setPromptOpen(true);
  }, [isUnlocked]);

  const closePrompt = useCallback(() => {
    afterUnlockRef.current = null;
    setPromptOpen(false);
  }, []);

  const completePrompt = useCallback(() => {
    const next = afterUnlockRef.current;
    afterUnlockRef.current = null;
    setPromptOpen(false);
    next?.();
  }, []);

  return (
    <AdminLockContext.Provider
      value={{ isUnlocked, unlock, lock, requestUnlock, promptOpen, closePrompt, completePrompt }}
    >
      {children}
    </AdminLockContext.Provider>
  );
};

export const useAdminLock = () => {
  const ctx = useContext(AdminLockContext);
  if (!ctx) throw new Error('useAdminLock must be used within an AdminLockProvider');
  return ctx;
};
