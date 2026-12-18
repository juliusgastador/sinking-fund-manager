/**
 * SINKING FUND MANAGER
 * Add Member form (admin only)
 *
 * All text is inserted with textContent (never innerHTML).
 * Each head pays PHP 50 per day (same rule as the backend).
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

const RATE_PER_HEAD = 50;
const MAX_HEADS = 10;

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

function textInput(type, placeholder) {
  const input = el("input");
  input.type = type;
  if (placeholder) input.placeholder = placeholder;
  return input;
}

// Today's date in Manila, formatted yyyy-mm-dd.
function todayManila() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Manila"
  });
}

function peso(value) {
  return "₱" + Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}


/**
 * Draw the Add Member form inside the given container.
 * Fires a "member-added" event after a successful save.
 */
function loadAddMemberForm(container) {
  container.replaceChildren();

  const nameInput = textInput("text", "Full name");
  nameInput.maxLength = 40;

  const emailInput = textInput("email", "name@example.com");
  emailInput.maxLength = 100;

  const headsInput = textInput("number");
  headsInput.min = "1";
  headsInput.max = String(MAX_HEADS);
  headsInput.step = "1";
  headsInput.value = "1";

  const startInput = textInput("date");
  startInput.value = todayManila();

  const dailyText = el("strong", "", peso(RATE_PER_HEAD));
  const dailyRow = el("p", "");
  dailyRow.append("Daily contribution: ", dailyText);

  const status = el("p", "muted");
  status.style.whiteSpace = "pre-wrap";

  const submitButton = el("button", "", "Add member");
  submitButton.type = "button";

  container.append(
    field("Name", nameInput),
    field("Email", emailInput),
    field("Heads (1 head = ₱50/day)", headsInput),
    field("Start date", startInput),
    dailyRow,
    submitButton,
    status
  );

  const currentHeads = () => Number(headsInput.value);

  headsInput.addEventListener("input", () => {
    const heads = currentHeads();
    dailyText.textContent = Number.isInteger(heads) && heads > 0
      ? peso(heads * RATE_PER_HEAD)
      : peso(0);
  });

  submitButton.addEventListener("click", async () => {
    const name = nameInput.value.trim().replace(/\s+/g, " ");
    const email = emailInput.value.trim();
    const heads = currentHeads();
    const startDate = startInput.value;

    if (!name) {
      status.textContent = "Please enter the member's name.";
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status.textContent = "Please enter a valid email address.";
      return;
    }

    if (!Number.isInteger(heads) || heads < 1 || heads > MAX_HEADS) {
      status.textContent = "Heads must be a whole number from 1 to " + MAX_HEADS + ".";
      return;
    }

    if (!startDate) {
      status.textContent = "Please choose the start date.";
      return;
    }

    const ok = window.confirm(
      "Add this member?\n\n" +
      "Name: " + name + "\n" +
      "Email: " + email + "\n" +
      "Heads: " + heads + "\n" +
      "Daily contribution: " + peso(heads * RATE_PER_HEAD) + "\n" +
      "Start date: " + startDate + "\n\n" +
      "Daily ledger rows will be created until the end of the fund."
    );

    if (!ok) return;

    submitButton.disabled = true;
    status.textContent = "Saving... (this can take a few seconds)";

    try {
      const result = await apiRequest("addMember", {
        idToken: getIdToken(),
        member: { name, email, heads, startDate }
      });

      status.textContent =
        "Member added: " + result.name + " (" +
        peso(result.dailyContribution) + "/day, " +
        result.ledgerRowsCreated + " ledger days).";

      nameInput.value = "";
      emailInput.value = "";
      headsInput.value = "1";
      dailyText.textContent = peso(RATE_PER_HEAD);

      container.dispatchEvent(new CustomEvent("member-added", { bubbles: true }));

    } catch (error) {
      status.textContent = "Error: " + (error.message || "Could not add the member.");

    } finally {
      submitButton.disabled = false;
    }
  });
}


export { loadAddMemberForm };
