
/**
 * SINKING FUND MANAGER
 * API Communication Layer
 *
 * Responsibilities:
 * - Communicate with the Cloudflare Worker.
 * - Handle API errors consistently.
 * - Validate JSON responses.
 *
 * No secrets or private credentials belong in this file.
 */

const API_CONFIG = {
  BASE_URL:
    "https://sinking-fund-api.gastadorjulius08.workers.dev/"
};


/**
 * Send a request to the backend API.
 *
 * @param {string} action - API action to execute.
 * @param {Object} payload - Additional request data.
 * @returns {Promise<Object>} Backend response.
 */
async function apiRequest(action, payload = {}) {
  if (!action) {
    throw new Error("API action is required.");
  }

  try {
    const response = await fetch(API_CONFIG.BASE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        action,
        ...payload
      })
    });

    const responseData = await response.json();

    if (!response.ok || responseData.success !== true) {
      throw new Error(
        responseData.error || "Backend request failed."
      );
    }

    return responseData;

  } catch (error) {
    console.error("[API ERROR]", {
      action,
      message: error.message
    });

    throw error;
  }
}


/**
 * Test the connection to Cloudflare Worker
 * and Google Apps Script.
 *
 * This test does not access payment records
 * or modify spreadsheet data.
 */
async function testBackendConnection() {
  return apiRequest("health");
}


// Export functions for other frontend modules.
export {
  apiRequest,
  testBackendConnection
};
