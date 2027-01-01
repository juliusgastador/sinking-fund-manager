/**
 * SINKING FUND MANAGER
 * Settings (read-only)
 *
 * Responsibilities:
 * - Load the fund settings from the backend (administrator only).
 * - Show them in a table. Nothing can be edited here: formulas in
 *   the Google Sheet depend on these values, so they are changed
 *   in the Sheet itself.
 *
 * All text is inserted with textContent (never innerHTML).
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";


/** Create an element with optional class and text. */
function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}


/** Build the Setting / Value / Notes table. */
function createSettingsTable(settings) {
  const table = createElement("table", "settings-table");

  const headRow = createElement("tr");

  ["Setting", "Value", "Notes"].forEach(header => {
    headRow.append(createElement("th", "", header));
  });

  const head = createElement("thead");
  head.append(headRow);

  const body = createElement("tbody");

  settings.forEach(item => {
    const row = createElement("tr");

    row.append(
      createElement("td", "", item.name),
      createElement("td", "settings-value", item.value),
      createElement("td", "muted", item.note)
    );

    body.append(row);
  });

  table.append(head, body);

  return table;
}


/**
 * Load the settings and draw them inside the container.
 * Errors are thrown so the page can handle them in one place.
 */
async function loadSettingsSection(container) {
  const data = await apiRequest("getSettings", { idToken: getIdToken() });

  container.replaceChildren();

  container.append(
    createElement(
      "p",
      "muted",
      "Read-only. To change a value, edit the Settings sheet in Google Sheets."
    )
  );

  if (!data.settings || data.settings.length === 0) {
    container.append(createElement("p", "muted", "No settings found."));
    return;
  }

  container.append(createSettingsTable(data.settings));
}


export { loadSettingsSection };
