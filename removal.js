/**
 * SINKING FUND MANAGER
 * Remove Member form (administrator only)
 *
 * Step 1: "Check member" asks the backend for a pre-check summary.
 *         Nothing is changed at this step.
 * Step 2: only if the member has no unpaid balance and no advance,
 *         the administrator can choose a reason and confirm.
 *
 * All text is inserted with textContent (never innerHTML).
 * The backend repeats every check; this page is only a convenience.
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

const REASONS = ["Left the group", "Added by mistake", "Other"];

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


/**
 * Draw the pre-check summary and, when allowed, the removal form.
 */
function renderPreview(container, details, status, result) {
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

  // Blocked: explain why and stop.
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

  const removeButton = el("button", "", "Remove member");
  removeButton.type = "button";

  details.append(
    el(
      "p",
      "muted",
      "Future unpaid days will be marked Removed. " +
      "Paid records and transactions stay."
    ),
    field("Reason", reasonSelect),
    field("Note (optional)", noteInput),
    removeButton
  );

  removeButton.addEventListener("click", async () => {
    const note = noteInput.value.trim();

    const ok = window.confirm(
      "Remove this member?\n\n" +
      "Name: " + result.name + "\n" +
      "Reason: " + reasonSelect.value +
      (note ? " - " + note : "") + "\n\n" +
      result.futureUnpaidDays + " future unpaid day(s) will be marked Removed.\n" +
      "Paid records and transactions stay.\n\n" +
      "Undoing this needs the Google Sheet (Reactivate is not on the website yet)."
    );

    if (!ok) return;

    removeButton.disabled = true;
    status.textContent = "Removing... (this can take a few seconds)";

    try {
      const removal = await apiRequest("removeMember", {
        idToken: getIdToken(),
        removal: {
          name: result.name,
          confirm: true,
          reason: reasonSelect.value,
          note: note
        }
      });

      if (!removal.removed) {
        status.textContent =
          "Not removed. " + (removal.blockers || []).join(" ");
        return;
      }

      container.dispatchEvent(
        new CustomEvent("member-removed", { bubbles: true })
      );

      await loadRemoveMemberForm(
        container,
        "Member removed: " + removal.name + ". " +
        removal.futureUnpaidDays + " future unpaid day(s) marked Removed."
      );

    } catch (error) {
      status.textContent =
        "Error: " + (error.message || "Could not remove the member.");

    } finally {
      removeButton.disabled = false;
    }
  });
}


/**
 * Draw the Remove Member form inside the given container.
 * Fires a "member-removed" event after a successful removal.
 */
async function loadRemoveMemberForm(container, message) {
  container.replaceChildren();

  const select = el("select");
  select.append(option("", "Select a member"));

  const checkButton = el("button", "", "Check member");
  checkButton.type = "button";

  const status = el("p", "muted");
  status.style.whiteSpace = "pre-wrap";

  const details = el("div");

  container.append(field("Member", select), checkButton, status, details);

  status.textContent = "Loading members...";
  checkButton.disabled = true;

  try {
    const data = await apiRequest("getPaymentFormData", {
      idToken: getIdToken()
    });

    (data.members || []).forEach(member => {
      select.append(option(member.name, member.name));
    });

    status.textContent = message || "";

  } catch (error) {
    status.textContent =
      "Error: " + (error.message || "Could not load the members.");
    return;

  } finally {
    checkButton.disabled = false;
  }

  select.addEventListener("change", () => {
    details.replaceChildren();
    status.textContent = "";
  });

  checkButton.addEventListener("click", async () => {
    const name = select.value;

    details.replaceChildren();

    if (!name) {
      status.textContent = "Please select a member.";
      return;
    }

    checkButton.disabled = true;
    status.textContent = "Checking...";

    try {
      const result = await apiRequest("removeMember", {
        idToken: getIdToken(),
        removal: { name: name, confirm: false }
      });

      status.textContent = "";
      renderPreview(container, details, status, result);

    } catch (error) {
      status.textContent =
        "Error: " + (error.message || "Could not check the member.");

    } finally {
      checkButton.disabled = false;
    }
  });
}


export { loadRemoveMemberForm };
