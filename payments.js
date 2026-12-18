/**
 * SINKING FUND MANAGER
 * Payment form (admin only)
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

function field(labelText, input) {
  const wrap = el("div", "field");
  const label = el("label", "", labelText);
  label.append(input);
  wrap.append(label);
  return wrap;
}

function dateInput(value) {
  const input = el("input");
  input.type = "date";
  if (value) input.value = value;
  return input;
}

// Today's date in Manila, formatted yyyy-mm-dd.
function todayManila() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Manila"
  });
}

// Number of days from start to end, inclusive.
function countDays(start, end) {
  if (!start || !end) return 0;
  const ms = Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z");
  return Math.round(ms / 86400000) + 1;
}

function peso(value) {
  return "₱" + Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}


async function loadPaymentForm(container) {
  const data = await apiRequest("getPaymentFormData", {
    idToken: getIdToken()
  });

  const members = data.members || [];
  container.replaceChildren();

  if (members.length === 0) {
    container.append(el("p", "muted", "No members found."));
    return;
  }

  // Inputs.
  const memberSelect = el("select");
  members.forEach(m => {
    const option = el("option", "", m.name + " (" + peso(m.dailyRate) + "/day)");
    option.value = m.name;
    memberSelect.append(option);
  });

  const typeSelect = el("select");
  [["Daily", "Daily payment"], ["Advance", "Advance payment"]].forEach(([value, text]) => {
    const option = el("option", "", text);
    option.value = value;
    typeSelect.append(option);
  });

  const receivedInput = dateInput(todayManila());
  const paymentDateInput = dateInput(todayManila());
  const startInput = dateInput("");
  const endInput = dateInput("");

  const amountText = el("strong", "", peso(0));
  const status = el("p", "muted");
  status.style.whiteSpace = "pre-wrap";

  const submitButton = el("button", "", "Record payment");
  submitButton.type = "button";

  const dailyFields = [field("Contribution date", paymentDateInput)];
  const advanceFields = [
    field("Coverage start", startInput),
    field("Coverage end", endInput)
  ];

  const amountRow = el("p", "");
  amountRow.append("Amount: ", amountText);

  container.append(
    field("Member", memberSelect),
    field("Payment type", typeSelect),
    field("Date money was received", receivedInput),
    ...dailyFields,
    ...advanceFields,
    amountRow,
    submitButton,
    status
  );

  // Helpers that depend on the inputs.
  const currentRate = () =>
    (members.find(m => m.name === memberSelect.value) || {}).dailyRate || 0;

  const currentDays = () => countDays(startInput.value, endInput.value);

  const currentAmount = () =>
    typeSelect.value === "Daily"
      ? currentRate()
      : currentRate() * Math.max(currentDays(), 0);

  function refreshView() {
    const isDaily = typeSelect.value === "Daily";
    dailyFields.forEach(f => f.classList.toggle("hidden", !isDaily));
    advanceFields.forEach(f => f.classList.toggle("hidden", isDaily));
    amountText.textContent = peso(currentAmount());
  }

  [memberSelect, typeSelect, startInput, endInput].forEach(input =>
    input.addEventListener("change", refreshView)
  );

  refreshView();

  // Submit.
  submitButton.addEventListener("click", async () => {
    const isDaily = typeSelect.value === "Daily";
    const amount = currentAmount();

    if (!receivedInput.value) {
      status.textContent = "Please choose the date money was received.";
      return;
    }

    if (isDaily && !paymentDateInput.value) {
      status.textContent = "Please choose the contribution date.";
      return;
    }

    if (!isDaily && currentDays() <= 0) {
      status.textContent = "Coverage end must be on or after the start date.";
      return;
    }

    if (amount <= 0) {
      status.textContent = "Invalid amount.";
      return;
    }

    const summary = isDaily
      ? "Contribution date: " + paymentDateInput.value
      : "Coverage: " + startInput.value + " to " + endInput.value +
        " (" + currentDays() + " days)";

    const ok = window.confirm(
      "Record this payment?\n\n" +
      "Member: " + memberSelect.value + "\n" +
      "Type: " + typeSelect.value + "\n" +
      summary + "\n" +
      "Amount: " + peso(amount) + "\n\n" +
      "An email receipt will be sent to the member."
    );

    if (!ok) return;

    submitButton.disabled = true;
    status.textContent = "Saving...";

    try {
      const result = await apiRequest("submitPayment", {
        idToken: getIdToken(),
        formData: {
          member: memberSelect.value,
          paymentType: typeSelect.value,
          receivedDate: receivedInput.value,
          amount: amount,
          paymentDate: paymentDateInput.value,
          startDate: startInput.value,
          endDate: endInput.value
        }
      });

      status.textContent = result.message || "Payment recorded.";
      container.dispatchEvent(new CustomEvent("payment-saved", { bubbles: true }));

    } catch (error) {
      status.textContent = "Error: " + (error.message || "Could not save payment.");

    } finally {
      submitButton.disabled = false;
    }
  });
}


export { loadPaymentForm };
