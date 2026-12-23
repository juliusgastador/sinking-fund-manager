/**
 * SINKING FUND MANAGER
 * Remove Member dialog (administrator only)
 *
 * Opens from the Remove button on a member row.
 * 1) Shows a pre-check (nothing is changed).
 * 2) If the member has no unpaid balance and no advance, the administrator
 *    chooses a reason and types the member's name to confirm.
 *
 * All text is inserted with textContent (never innerHTML).
 * The backend repeats every check; this page is only a convenience.
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

const REASONS = ["Left the group", "Added by mistake", "Other"];

let overlay = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function field(labelText, input) {
  const wrap = el("div", "field");
  const label = el("label", "", labelText);
  label.append(input);
  wrap.append(label);
  return wrap;
}

function option(value, text) {
  const node = el("option", "", text);
  node.value = value;
  return node;
}

function peso(value) {
  return "₱" + Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function closeDialog() {
  if (overlay) {
    overlay.remove();
    overlay = null;
  }
}

function buildDialog() {
  closeDialog();

  overlay = el("div", "history-modal");
  overlay.style.display = "block";

  const box = el("div", "history-content");
  box.style.maxWidth = "520px";

  overlay.append(box);
  document.body.append(overlay);

  overlay.addEventListener("click", event => {
    if (event.target === overlay) closeDialog();
  });

  return box;
}


/**
 * Draw the pre-check summary and, when allowed, the removal form.
 */
function renderPreview(box, status, details, result, onRemoved) {
  details.replaceChildren();

  const lines = [
    ["Name", result.name],
    ["Heads", String(result.heads)],
    ["Daily contribution", peso(result.dailyContribution)],
    ["Total paid", peso(result.totalPaid)],
    [
      "Unpaid up to today",
      peso(result.debtAmount) + " (" + result.debtDays + " day(s))"
    ],
    [
      "Advance for future days",
      peso(result.advanceAmount) + " (" + result.advanceDays + " day(s))"
    ],
    ["Future unpaid days", String(result.futureUnpaidDays)]
  ];

  const table = el("table");
  const body = el("tbody");

  lines.forEach(([label, value]) => {
    const row = el("tr");
    row.append(el("td", "", label), el("td", "", value));
    body.append(row);
  });

  table.append(body);
  details.append(table);

  // Blocked: explain why. There is no Remove button.
  if (!result.canRemove) {
    details.append(el("p", "error", "This member cannot be removed yet."));

    (result.blockers || []).forEach(text => {
      details.append(el("p", "error", text));
    });

    return;
  }

  const reasonSelect = el("select");
  REASONS.forEach(reason => reasonSelect.append(option(reason, reason)));

  const noteInput = el("input");
  noteInput.type = "text";
  noteInput.maxLength = 100;
  noteInput.placeholder = "Optional note";

  const confirmInput = el("input");
  confirmInput.type = "text";
  confirmInput.placeholder = result.name;
  confirmInput.autocomplete = "off";

  const removeButton = el("button", "remove-btn", "Remove member");
  removeButton.type = "button";
  removeButton.disabled = true;

  details.append(
    el(
      "p",
      "muted",
      "Future unpaid days will be marked Removed. " +
      "Paid records and transactions stay."
    ),
    field("Reason", reasonSelect),
    field("Note (optional)", noteInput),
    field("Type " + result.name + " to confirm", confirmInput),
    removeButton
  );

  confirmInput.addEventListener("input", () => {
    removeButton.disabled =
      confirmInput.value.trim().toLowerCase() !== result.name.toLowerCase();
  });

  removeButton.addEventListener("click", async () => {
    removeButton.disabled = true;
    confirmInput.disabled = true;
    status.textContent = "Removing... (this can take a few seconds)";

    try {
      const removal = await apiRequest("removeMember", {
        idToken: getIdToken(),
        removal: {
          name: result.name,
          confirm: true,
          reason: reasonSelect.value,
          note: noteInput.value.trim()
        }
      });

      if (!removal.removed) {
        status.textContent =
          "Not removed. " + (removal.blockers || []).join(" ");
        confirmInput.disabled = false;
        return;
      }

      details.replaceChildren();
      status.textContent =
        "Member removed: " + removal.name + ". " +
        removal.futureUnpaidDays + " future unpaid day(s) marked Removed.";

      if (typeof onRemoved === "function") onRemoved();

    } catch (error) {
      status.textContent =
        "Error: " + (error.message || "Could not remove the member.") +
        " Please check the Sheet before trying again.";
      confirmInput.disabled = false;
      removeButton.disabled = false;
    }
  });
}


/**
 * Open the dialog for one member.
 */
async function openRemoveMemberDialog(name, onRemoved) {
  const box = buildDialog();

  const title = el("h2", "", "Remove member");
  title.style.margin = "0 0 12px";

  const status = el("p", "muted", "Checking...");
  status.style.whiteSpace = "pre-wrap";

  const details = el("div");

  const closeButton = el("button", "", "Close");
  closeButton.type = "button";
  closeButton.style.marginTop = "12px";
  closeButton.addEventListener("click", closeDialog);

  box.append(title, status, details, closeButton);

  try {
    const result = await apiRequest("removeMember", {
      idToken: getIdToken(),
      removal: { name: name, confirm: false }
    });

    status.textContent = "";
    renderPreview(box, status, details, result, onRemoved);

  } catch (error) {
    status.textContent =
      "Error: " + (error.message || "Could not check the member.");
  }
}


export { openRemoveMemberDialog };
