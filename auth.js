/**
 * SINKING FUND MANAGER
 * Google Sign-In (Authentication Layer)
 *
 * Responsibilities:
 * - Show the Google Sign-In button.
 * - Send the Google ID token to the backend for verification.
 * - Keep the token in memory only (never in localStorage).
 *
 * The backend always re-verifies the token on every request.
 */

import { APP_CONFIG } from "./config.js";
import { apiRequest } from "./api.js";

// Token is kept in memory only. Refreshing the page signs the user out.
let currentIdToken = null;

// Callbacks supplied by the page: onSignedIn, onSignedOut, onError.
let handlers = {};


/**
 * Wait until Google's sign-in script has finished loading.
 */
function waitForGoogleIdentity(timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();

    const timer = setInterval(() => {
      if (window.google?.accounts?.id) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - startedAt > timeoutMs) {
        clearInterval(timer);
        reject(
          new Error("Google Sign-In could not load. Check your internet connection.")
        );
      }
    }, 100);
  });
}


/**
 * Called by Google after the user chooses an account.
 * The backend decides whether this account is an administrator.
 */
async function handleCredentialResponse(response) {
  try {
    const idToken = response.credential;

    const result = await apiRequest("verifyAdmin", { idToken });

    currentIdToken = idToken;
    handlers.onSignedIn({ email: result.email, role: result.role });

  } catch (error) {
    currentIdToken = null;
    handlers.onError(error);
  }
}


/**
 * Start Google Sign-In and draw the button.
 *
 * @param {Object} options
 * @param {string} options.buttonContainerId - Element that holds the button.
 * @param {Function} options.onSignedIn - Receives { email }.
 * @param {Function} options.onSignedOut - Called after sign-out.
 * @param {Function} options.onError - Receives an Error.
 */
async function initAuth(options) {
  handlers = options;

  await waitForGoogleIdentity();

  google.accounts.id.initialize({
    client_id: APP_CONFIG.GOOGLE_CLIENT_ID,
    callback: handleCredentialResponse,
    auto_select: false,
    cancel_on_tap_outside: true
  });

  google.accounts.id.renderButton(
    document.getElementById(options.buttonContainerId),
    {
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "rectangular"
    }
  );
}


/**
 * Return the current ID token (null if signed out).
 */
function getIdToken() {
  return currentIdToken;
}


/**
 * Sign the user out of this website.
 */
function signOut() {
  currentIdToken = null;

  if (window.google?.accounts?.id) {
    google.accounts.id.disableAutoSelect();
  }

  handlers.onSignedOut();
}


export { initAuth, getIdToken, signOut };
