/**
 * SINKING FUND MANAGER
 * Member email monitoring (send / resend monthly statements)
 *
 * All text is inserted with textContent (never innerHTML).
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Current month in Manila, formatted yyyy-mm.
function currentMonthManila() {
  return new Date()
    .toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })
    .slice(0, 7);
}

function formatSentAt(value) {
  const date = new Date(value);

  if (isNaN(date.getTime())) return String(value);

  return date.toLocaleString("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Manila"
  });
}

function statusClass(status) {
  if (status === "SENT" || status === "TEST SENT") return "email-ok";
  if (status === "FAILED") return "email-failed";
  return "email-pending";
}

/**
 * Draw the email monitor inside the given container.
 * Fires a "statement-sent" event after a successful send.
 */
function loadEmailMonitor(container, { canSend = false } = {}) {
  container.replaceChildren();

  const monthInput = el("input");
  monthInput.type = "month";
  monthInput.value = currentMonthManila();

  const monthField = el("div", "field");
  const monthLabel = el("label", "", "Reporting month");
  monthLabel.append(monthInput);
  monthField.append(monthLabel);

  const list = el("div", "email-list");
  const message = el("p", "muted");
  message.style.whiteSpace = "pre-wrap";

  container.append(monthField, list, message);

  const selectedParts = () => monthInput.value.split("-");

  async function loadStatuses() {
    if (!monthInput.value) return;

    const [year, month] = selectedParts();

    list.textContent = "Loading member email status...";

    try {
      const data = await apiRequest("getEmailStatuses", {
        idToken: getIdToken(),
        year: Number(year),
        month: Number(month)
      });

      renderList(data.members || [], year, month, canSend);

    } catch (error) {
      list.textContent =
        "Unable to load email statuses: " + (error.message || "Unknown error.");
    }
  }

  function renderList(members, year, month, canSend) {
    list.replaceChildren();

    if (members.length === 0) {
      list.textContent = "No members found.";
      return;
    }

    members.forEach(member => {
      const row = el("div", "email-row");
      const info = el("div");

      info.append(
        el("strong", "", member.name),
        el("div", "email-status " + statusClass(member.status), member.status)
      );

      if (member.sentAt) {
        info.append(
          el("div", "muted", "Last sent: " + formatSentAt(member.sentAt))
        );
      }

            row.append(info);

      if (canSend) {
      const button = el(
          "button",
          "",
          member.status === "NOT SENT" ? "Send" : "Resend"
        );

        button.type = "button";

        button.addEventListener("click", () =>
          sendStatement(member.name, year, month, button)
        );

        row.append(button);
      }
      
      list.append(row);
    });
  }

  async function sendStatement(memberName, year, month, button) {
    const ok = window.confirm(
      "Send the monthly statement to " + memberName +
      " for " + month + "/" + year + "?\n\n" +
      "The PDF statement will be emailed to the member's real email address."
    );

    if (!ok) return;

    const originalText = button.textContent;

    button.disabled = true;
    button.textContent = "Sending...";
    message.textContent = "";

    try {
      const result = await apiRequest("sendManualStatement", {
        idToken: getIdToken(),
        memberName: memberName,
        year: Number(year),
        month: Number(month)
      });

      message.textContent =
        (result.member || memberName) + ": " +
        (result.status || "Sent") + " - " +
        (result.month || month + "/" + year);

      container.dispatchEvent(
        new CustomEvent("statement-sent", { bubbles: true })
      );

      await loadStatuses();

    } catch (error) {
      message.textContent =
        "Email sending failed: " + (error.message || "Unknown error.");

      button.disabled = false;
      button.textContent = originalText;
    }
  }

  monthInput.addEventListener("change", loadStatuses);

  loadStatuses();
}

export { loadEmailMonitor };
