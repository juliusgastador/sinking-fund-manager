/**
 * SINKING FUND MANAGER
 * Member contribution history (modal, print, save as PDF)
 *
 * All text is inserted with textContent (never innerHTML).
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

let modal = null;
let titleElement = null;
let bodyElement = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function peso(value) {
  return "₱" + Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function buildTable(headers, rows, colorStatusIndex) {
  const table = el("table", "history-table");
  const headRow = el("tr");

  headers.forEach(label => headRow.append(el("th", "", label)));

  const thead = el("thead");
  thead.append(headRow);
  table.append(thead);

  const tbody = el("tbody");

  rows.forEach(values => {
    const row = el("tr");

    values.forEach((value, index) => {
      const cell = el("td", "", value);

      if (index === colorStatusIndex) {
        cell.style.fontWeight = "bold";
        cell.style.color =
          value === "Paid" ? "#15803d" :
          value === "Partial" ? "#d97706" :
          "#dc2626";
      }

      row.append(cell);
    });

    tbody.append(row);
  });

  table.append(tbody);
  return table;
}

function renderHistory(data) {
  const transactions = data.transactions || [];
    // Oldest day first (Dec 1, 2026 at the top).
  const ledger = (data.ledger || []).slice().reverse();

  const sum = (items, key) =>
    items.reduce((total, item) => total + Number(item[key] || 0), 0);

  bodyElement.replaceChildren();

  // Summary cards.
  const summary = el("div", "history-summary");

  [
    ["Total Cash Received", sum(transactions, "amount")],
    ["Advance Credits Applied", sum(ledger, "advanceCredit")],
    ["Outstanding Due", sum(ledger, "outstanding")]
  ].forEach(([label, value]) => {
    const card = el("div");
    card.append(el("p", "", label), el("strong", "", peso(value)));
    summary.append(card);
  });

  bodyElement.append(summary);

  // Payment transactions.
  bodyElement.append(el("h3", "", "Payment Transactions"));

  if (transactions.length === 0) {
    bodyElement.append(el("p", "muted", "No payment transactions found."));
  } else {
    bodyElement.append(
      buildTable(
        ["Date Received", "Payment Type", "Amount", "Coverage"],
        transactions.map(item => [
          item.date, item.type, peso(item.amount), item.coverage
        ]),
        -1
      )
    );
  }

  // Daily contribution history (scrolls on screen, full length in print).
  bodyElement.append(el("h3", "", "Daily Contribution History"));

  if (ledger.length === 0) {
    bodyElement.append(el("p", "muted", "No daily contribution records found."));
  } else {
    const scrollBox = el("div", "history-scroll");

    scrollBox.append(
      buildTable(
        ["Date", "Cash Advance Received", "Daily Contribution Status"],
        ledger.map(item => [
          item.date,
          Number(item.cashAdvanceReceived || 0) > 0
            ? peso(item.cashAdvanceReceived)
            : "—",
          item.status
        ]),
        2
      )
    );

    bodyElement.append(scrollBox);
  }
}

/**
 * Print or save as PDF. The content is cloned (no inline script needed).
 */
function printHistory() {
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Please allow pop-ups to print or save as PDF.");
    return;
  }

  const doc = printWindow.document;

  doc.open();
  doc.write(
    "<!DOCTYPE html><html><head><meta charset='UTF-8'><title></title>" +
    "<style>" +
    "body{font-family:Arial,sans-serif;padding:25px;color:#263238;}" +
    "h2{color:#1b4332;margin-bottom:20px;}" +
    "h3{margin-top:25px;margin-bottom:12px;}" +
    ".history-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:25px;}" +
    ".history-summary div{background:#f1f5f9;padding:12px;border-radius:6px;}" +
    ".history-summary p{font-size:11px;color:#64748b;margin:0 0 6px;}" +
    ".history-summary strong{font-size:16px;color:#1b4332;}" +
    "table{width:100%;border-collapse:collapse;margin-bottom:20px;}" +
    "th,td{border:1px solid #ddd;padding:8px;text-align:left;font-size:11px;}" +
    "th{background:#f1f5f9;}" +
    "thead{display:table-header-group;}" +
    "tr{page-break-inside:avoid;}" +
    "</style></head><body></body></html>"
  );
  doc.close();

  doc.title = titleElement.textContent;

  const heading = doc.createElement("h2");
  heading.textContent = titleElement.textContent;
  doc.body.append(heading);

  Array.from(bodyElement.children).forEach(child => {
    doc.body.append(doc.importNode(child, true));
  });

  printWindow.focus();
  setTimeout(() => printWindow.print(), 300);
}

function closeHistory() {
  if (modal) modal.style.display = "none";
}

function buildModal() {
  modal = el("div", "history-modal");

  const content = el("div", "history-content");
  const header = el("div", "history-header");
  titleElement = el("h2", "", "Contribution History");

  const actions = el("div", "history-actions");

  const printButton = el("button", "print-btn", "🖨️ Print");
  const pdfButton = el("button", "pdf-btn", "📄 Save as PDF");
  const closeButton = el("button", "close-btn", "Close");

  [printButton, pdfButton, closeButton].forEach(b => (b.type = "button"));

  printButton.addEventListener("click", printHistory);
  pdfButton.addEventListener("click", printHistory);
  closeButton.addEventListener("click", closeHistory);

  actions.append(printButton, pdfButton, closeButton);
  header.append(titleElement, actions);

  bodyElement = el("div", "");
  content.append(header, bodyElement);
  modal.append(content);

  // Click outside the box, or press Escape, to close.
  modal.addEventListener("click", event => {
    if (event.target === modal) closeHistory();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeHistory();
  });

  document.body.append(modal);
}

/**
 * Open the modal for one member and load the history.
 */
async function openMemberHistory(memberName) {
  if (!modal) buildModal();

  titleElement.textContent = memberName + " - Contribution History";
  bodyElement.textContent = "Loading contribution history...";
  modal.style.display = "block";

  try {
    const data = await apiRequest("getMemberHistory", {
      memberName: memberName,
      idToken: getIdToken()
    });

    renderHistory(data);

  } catch (error) {
    bodyElement.textContent =
      "Unable to load history: " + (error.message || "Unknown error.");
  }
}

export { openMemberHistory, closeHistory };
