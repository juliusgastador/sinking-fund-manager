/**
 * SINKING FUND MANAGER
 * Dashboard (read-only)
 *
 * Responsibilities:
 * - Load dashboard figures from the backend.
 * - Draw them on the page.
 *
 * All text is inserted with textContent (never innerHTML),
 * so spreadsheet data can never run as code in the browser.
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP"
});


/**
 * Format a number as Philippine pesos.
 */
function formatPeso(value) {
  return pesoFormatter.format(Number(value) || 0);
}


/**
 * Create an element with optional class and text.
 */
function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}


/**
 * Create one summary card (label + value).
 */
function createSummaryCard(label, value) {
  const card = createElement("div", "summary-card");

  card.append(
    createElement("div", "summary-label", label),
    createElement("div", "summary-value", value)
  );

  return card;
}


/**
 * Create a table. Rows are arrays of plain text values.
 */
function createTable(headers, rows, emptyMessage) {
  if (rows.length === 0) {
    return createElement("p", "muted", emptyMessage);
  }

  const table = createElement("table");

  // Header row.
  const headRow = createElement("tr");

  headers.forEach(header => {
    headRow.append(createElement("th", "", header));
  });

  const tableHead = createElement("thead");
  tableHead.append(headRow);
  table.append(tableHead);

  // Body rows.
  const tableBody = createElement("tbody");

  rows.forEach(rowValues => {
    const row = createElement("tr");

    rowValues.forEach(value => {
      row.append(createElement("td", "", value));
    });

    tableBody.append(row);
  });

  table.append(tableBody);

  return table;
}


/**
 * Describe the latest monthly email run.
 */
function describeEmailStatus(status) {
  if (!status) return "No monthly emails have been sent yet.";

  return (
    status.reportingMonth + " - " + status.status +
    " (" + status.successful + " sent, " +
    status.failed + " failed)"
  );
}

/**
 * "2026-12-24" becomes "Dec 24".
 */
function shortDate(key) {
  if (!key) return "—";

  const [year, month, day] = key.split("-").map(Number);

    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
    "en-US",
    { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }
  );
}

/**
 * The "Loans" block: a heading and a row of summary cards.
 * Earnings are the members' part only.
 */
function createLoanSummary(loan) {
  const wrap = createElement("div");
  const cards = createElement("div", "summary-grid");

  const overdueText = loan.overdueCount > 0
    ? loan.overdueCount + " (" + formatPeso(loan.overdueAmount) + ")"
    : "None";

  const todayText = loan.dueTodayCount > 0
    ? loan.dueTodayCount + " (" + formatPeso(loan.dueTodayAmount) + ")"
    : "None";

  cards.append(
    createSummaryCard("Active loans", String(loan.activeLoans)),
    createSummaryCard("Loans to collect", formatPeso(loan.toCollect)),
    createSummaryCard("Overdue installments", overdueText),
    createSummaryCard("Due today", todayText),
    createSummaryCard("Loan earnings so far", formatPeso(loan.memberEarnings))
  );

  wrap.append(createElement("h3", "", "Loan summary"), cards);

  return wrap;
}


/**
 * Draw the dashboard inside the given container.
 */
function renderDashboard(container, data, options) {
  container.replaceChildren();

  // Summary cards.
  const summary = createElement("div", "summary-grid");

  summary.append(
    createSummaryCard("Total cash received", formatPeso(data.totalCash)),
    createSummaryCard("Outstanding due (to date)", formatPeso(data.outstanding)),
    createSummaryCard("Remaining (whole fund)", formatPeso(data.totalRemaining)),
    createSummaryCard("Members", String(data.totalMembers)),
    createSummaryCard("Daily target", formatPeso(data.dailyTarget))
  );

  container.append(summary);

  // Loans (administrators only: the backend sends null for viewers).
  if (data.loanSummary) {
    container.append(createLoanSummary(data.loanSummary));
  }

  // Members.
  container.append(createElement("h3", "", "Members"));

  const membersTable = createTable(
    [
      "Name",
      "Daily contribution",
      "Next due",
      options && options.canRemove ? "Actions" : "Status"
    ],
    (data.members || []).map(member => [
      member.name,
      formatPeso(member.daily),
      shortDate(member.nextDue),
      ""
    ]),
    "No members found."
  );

  container.append(membersTable);
  membersTable.classList.add("members-table");

  // Full label on computers, short label on phones (chosen by CSS).
  const dailyHeader = membersTable.querySelector("th:nth-child(2)");

  if (dailyHeader) {
    dailyHeader.replaceChildren(
      createElement("span", "label-long", "Daily contribution"),
      createElement("span", "label-short", "Daily")
    );
  }

  // Each member row gets a name link, a History button and (admin only) Remove.
  membersTable.querySelectorAll("tbody tr").forEach(row => {
    const cell = row.firstElementChild;
    const name = cell.textContent;
    const link = createElement("button", "link-button", name);

    link.type = "button";

    const openHistory = () => {
      container.dispatchEvent(
        new CustomEvent("member-selected", { bubbles: true, detail: { name } })
      );
    };

    link.addEventListener("click", openHistory);
    cell.replaceChildren(link);

    const member = (data.members || []).find(item => item.name === name);

    if (member && member.dueState === "overdue") {
      row.children[2].classList.add("due-overdue");
    } else if (member && member.dueState === "today") {
      row.children[2].classList.add("due-today");
    }

    const actionCell = row.lastElementChild;

    if (options && options.canRemove) {
      // Administrators: History and Remove buttons.
      const actions = createElement("div", "actions");

      const historyButton = createElement("button", "", "History");
      historyButton.type = "button";
      historyButton.addEventListener("click", openHistory);

      const removeButton = createElement("button", "remove-btn", "Remove");
      removeButton.type = "button";

      removeButton.addEventListener("click", () => {
        container.dispatchEvent(
          new CustomEvent("member-remove-requested", {
            bubbles: true,
            detail: { name }
          })
        );
      });

      actions.append(historyButton, removeButton);
      actionCell.replaceChildren(actions);

    } else {
      // Viewers: no buttons, only the member's status.
      actionCell.replaceChildren(
        createElement("span", "status-active", "Active")
      );
    }
  });
  
  // Recent transactions.
  container.append(createElement("h3", "", "Recent transactions"));

  container.append(
    createTable(
      ["Date", "Member", "Type", "Amount"],
      (data.recentTransactions || []).map(item => [
        item.date,
        item.member,
        item.type,
        formatPeso(item.amount)
      ]),
      "No transactions yet."
    )
  );

  // Email status and update time.
  container.append(createElement("h3", "", "Latest monthly email"));
  container.append(
    createElement("p", "", describeEmailStatus(data.monthlyEmailStatus))
  );

  container.append(
    createElement("p", "muted", "Updated: " + (data.updatedAt || ""))
  );
}


/**
 * Load dashboard data and draw it.
 * Errors are thrown so the page can handle them in one place.
 */
async function loadAndRenderDashboard(container, options) {
  const data = await apiRequest("getDashboard", {
    idToken: getIdToken()
  });

  renderDashboard(container, data, options);
}


export { loadAndRenderDashboard };
