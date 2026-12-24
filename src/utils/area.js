/**
 * The app has two areas behind one sign-in screen; the login decides which one opens:
 *   /       companies using the POS
 *   /admin  the administrator, who decides who gets access
 * They can be open side by side in different tabs. Moving between them is a full
 * page load, so the area never changes while a page is running.
 */
export const IS_ADMIN_AREA = /^\/admin(\/|$)/.test(window.location.pathname);

export const goToAdminArea = () => window.location.assign('/admin');
export const goToCompanyArea = () => window.location.assign('/');
