/**
 * SINKING FUND MANAGER
 * Bottom navigation (tabs)
 *
 * Responsibilities:
 * - Show one section (panel) at a time, chosen from the bottom bar.
 * - Hide the administrator-only tabs from viewers.
 * - Remember the last tab for this browser tab (sessionStorage).
 *
 * Markup contract (index.html):
 * - Panels:  <div class="tab-panel" data-tab="home"> ...
 * - Buttons: <button class="nav-tab" data-tab="home"> ...
 * - Admin-only panels and buttons carry the attribute data-admin-only.
 */

const STORAGE_KEY = "sinkingFundActiveTab";
const DEFAULT_TAB = "home";

let allowAdminTabs = false;


/** Remember the tab. Storage can be blocked, so it is best effort. */
function rememberTab(name) {
  try {
    sessionStorage.setItem(STORAGE_KEY, name);
  } catch (error) {
    // Not important: the tab simply starts on Home next time.
  }
}


function recallTab() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || DEFAULT_TAB;
  } catch (error) {
    return DEFAULT_TAB;
  }
}


/** True when this tab may be shown for the current role. */
function isTabAllowed(name) {
  const panel = document.querySelector('.tab-panel[data-tab="' + name + '"]');

  if (!panel) return false;

  return allowAdminTabs || !panel.hasAttribute("data-admin-only");
}


/** Show one panel, highlight its button. Unknown names fall back to Home. */
function showTab(name) {
  const target = isTabAllowed(name) ? name : DEFAULT_TAB;

  document.querySelectorAll(".tab-panel").forEach(panel => {
    panel.classList.toggle("active", panel.dataset.tab === target);
  });

  document.querySelectorAll(".nav-tab").forEach(button => {
    const active = button.dataset.tab === target;

    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });

  rememberTab(target);
  window.scrollTo(0, 0);
}


/** Call once: taps on the bottom bar switch tabs. */
function initTabs() {
  const nav = document.getElementById("bottom-nav");

  nav.addEventListener("click", event => {
    const button = event.target.closest(".nav-tab");

    if (button) showTab(button.dataset.tab);
  });
}


/**
 * Call after sign-in. Viewers only get the tabs that are not
 * administrator-only; administrators get all of them.
 */
function setTabAccess(isAdmin) {
  allowAdminTabs = Boolean(isAdmin);

  document.querySelectorAll(".nav-tab[data-admin-only]").forEach(button => {
    button.classList.toggle("hidden", !allowAdminTabs);
  });

  showTab(recallTab());
}


export { initTabs, setTabAccess, showTab };
