/**
 * SINKING FUND MANAGER
 * Loans section (admin only)
 *
 * - Overview cards (fund cash, active loans, interest, penalties)
 * - New loan form with a preview before saving
 * - Every loan with its installments; record a payment or a
 *   late penalty (each one is previewed and confirmed first)
 *
 * All text is inserted with textContent (never innerHTML).
 * All rules are checked again by the backend; this file only
 * collects input and shows results.
 */

import { apiRequest } from "./api.js";
import { getIdToken } from "./auth.js";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];


/* =========================================
   SMALL HELPERS
========================================= */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Label of the amount field, by the way the interest is taken.
const AMOUNT_LABEL_DEDUCTED = "Amount to repay (face amount)";
const AMOUNT_LABEL_ADDED = "Amount the borrower receives (interest is added on top)";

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

function textInput(placeholder, maxLength) {
  const input = el("input");
  input.type = "text";
  input.placeholder = placeholder || "";
  input.maxLength = maxLength || 100;
  return input;
}

function selectInput(options) {
  const select = el("select");

  options.forEach(item => {
    const option = el("option", "", item.text);
    option.value = item.value;
    select.append(option);
  });

  return select;
}

// Today's date in Manila, formatted yyyy-mm-dd.
function todayManila() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function peso(value) {
  return "₱" + Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

// "2027-01-15" -> "Jan 15, 2027" (no time zone shifts).
function niceDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");

  if (!match) return value || "";

  return MONTHS[Number(match[2]) - 1] + " " + Number(match[3]) + ", " + match[1];
}

function percent(rate) {
  return Math.round(Number(rate || 0) * 10000) / 100 + "%";
}

function summaryCard(label, value) {
  const card = el("div", "summary-card");
  card.append(el("div", "summary-label", label), el("div", "summary-value", value));
  return card;
}

function simpleTable(headers, rows) {
  const table = el("table");
  const head = el("tr");

  headers.forEach(text => head.append(el("th", "", text)));
  table.append(head);

  rows.forEach(cells => {
    const row = el("tr");
    cells.forEach(text => row.append(el("td", "", text)));
    table.append(row);
  });

  return table;
}


/* =========================================
   MAIN ENTRY
========================================= */

/**
 * Load the loans section into `container`.
 */
async function loadLoanSection(container) {
  const data = await apiRequest("getLoans", { idToken: getIdToken() });

  container.replaceChildren();

  const reload = () => loadLoanSection(container).catch(error => {
    container.replaceChildren(
      el("p", "error", error.message || "Could not load loans.")
    );
  });

  container.append(
    buildOverview(data),
    buildTopUpReturn(data, reload),
    buildLoanForm(data, reload),
    buildLoanList(data, reload)
  );
}


/* =========================================
   OVERVIEW
========================================= */

function buildOverview(data) {
  const wrap = el("div");
  const grid = el("div", "summary-grid");

  grid.append(
    summaryCard("Cash in the fund", peso(data.fundCash)),
    summaryCard("Active loans", String(data.totals.activeLoans)),
    summaryCard("Interest charged", peso(data.totals.interestDeducted)),
    summaryCard("Penalties received", peso(data.totals.penaltiesReceived))
  );

  // Cash the fund still owes the administrator (top-ups not returned yet).
  if (data.adminOwed > 0) {
    grid.append(summaryCard("Owed to admin (top-ups)", peso(data.adminOwed)));
  }

  const rules = el(
    "p", "muted",
    "Interest " + percent(data.settings.interestRate) + " for " +
    data.settings.termMonths + " months, normally deducted when the cash is released " +
    "(added to the installments only for loans marked that way). " +
    "Late penalty " + percent(data.settings.penaltyRate) +
    " of the installment; the same installment moves to a later date."
  );

  wrap.append(grid, rules);
  return wrap;
}


/* =========================================
   RETURN OF THE ADMIN TOP-UP
========================================= */

/**
 * Lets the administrator take back cash added from personal savings.
 * Shown only while the fund still owes the administrator.
 */
function buildTopUpReturn(data, reload) {
  const wrap = el("div");

  if (!(data.adminOwed > 0)) return wrap;

  const amountInput = el("input");
  amountInput.type = "number";
  amountInput.min = "0.01";
  amountInput.step = "0.01";
  amountInput.placeholder = "Amount to return";

  const dateField = dateInput(todayManila());
  const button = el("button", "", "Return top-up");
  button.type = "button";
  const status = el("p", "muted");

  wrap.append(
    el("h3", "", "Return top-up to admin"),
    el("p", "muted",
      "The fund owes the administrator " + peso(data.adminOwed) +
      ". You can return at most the cash that is in the fund now."),
    field("Amount", amountInput),
    field("Date", dateField),
    button, status
  );

  button.addEventListener("click", async () => {
    const amount = Number(amountInput.value);

    if (!(amount > 0)) {
      status.textContent = "Please enter the amount to return.";
      return;
    }

    if (!dateField.value) {
      status.textContent = "Please choose the date.";
      return;
    }

    const request = { amount: amount, date: dateField.value };

    button.disabled = true;
    status.textContent = "Checking...";

    try {
      const preview = await apiRequest("returnAdminTopUp", {
        idToken: getIdToken(),
        topUpReturn: { ...request, preview: true }
      });

      const ok = window.confirm(
        "Record the return of this top-up?\n\n" +
        "Amount: " + peso(preview.amount) + "\n" +
        "Date: " + niceDate(preview.date) + "\n\n" +
        "Still owed to the administrator: " + peso(preview.owedBefore) +
        " -> " + peso(preview.owedAfter) + "\n" +
        "Cash in the fund: " + peso(preview.cashInHandBefore) +
        " -> " + peso(preview.cashInHandAfter)
      );

      if (!ok) {
        status.textContent = "";
        button.disabled = false;
        return;
      }

      status.textContent = "Saving...";

      const result = await apiRequest("returnAdminTopUp", {
        idToken: getIdToken(),
        topUpReturn: { ...request, preview: false }
      });

      await reload();
      alertDone(result.message);

    } catch (error) {
      status.textContent = "Error: " + (error.message || "Could not save.");
      button.disabled = false;
    }
  });

  return wrap;
}


/* =========================================
   NEW LOAN FORM
========================================= */

function buildLoanForm(data, reload) {
  const box = el("div", "card");
  box.append(el("h3", "", "New loan"));

  const typeSelect = selectInput([
    { value: "Non-member", text: "Non-member" },
    { value: "Member", text: "Member" }
  ]);

  const memberSelect = selectInput(
    data.members.map(name => ({ value: name, text: name }))
  );
  const nameInput = textInput("Borrower name", 60);
  const contactInput = textInput("Contact number", 30);
  const emailInput = textInput("Email (optional)", 100);

  const amountInput = el("input");
  amountInput.type = "number";
  amountInput.min = "1";
  amountInput.step = "0.01";
  amountInput.placeholder = "Amount to repay";

  // Normally the interest is deducted when the cash is released. For a
  // selected borrower it can instead be added to the installments.
  const interestAddedInput = el("input");
  interestAddedInput.type = "checkbox";

  const frequencySelect = selectInput(
    data.settings.frequencies.map(name => ({ value: name, text: name }))
  );
  const dateField = dateInput(todayManila());
  const collateralInput = textInput("Example: ATM card + 2 IDs", 200);

  const guarantorSelect = selectInput(
    [{ value: "", text: "None" }].concat(
      data.members.map(name => ({ value: name, text: name }))
    )
  );
  const notesInput = textInput("Notes (optional)", 200);

  // The administrator adds the cash the fund lacks from personal savings.
  const topUpInput = el("input");
  topUpInput.type = "checkbox";

  const amountField = field(AMOUNT_LABEL_DEDUCTED, amountInput);
  const memberField = field("Member", memberSelect);
  const nameField = field("Borrower name", nameInput);
  const contactField = field("Contact number (required for non-member)", contactInput);
  const collateralField = field("Collateral / documents held (required for non-member)", collateralInput);

  const previewButton = el("button", "", "Preview loan");
  previewButton.type = "button";

  const status = el("p", "muted");
  status.style.whiteSpace = "pre-wrap";

  const previewArea = el("div");

  box.append(
    field("Borrower type", typeSelect),
    memberField, nameField, contactField,
    field("Email", emailInput),
    amountField,
    field("Add the interest to the installments (the borrower receives the full amount)", interestAddedInput),
    field("Payment frequency", frequencySelect),
    field("Loan date", dateField),
    collateralField,
    field("Guarantor (a member, optional)", guarantorSelect),
    field("Notes", notesInput),
    field("Add the missing cash from my personal savings (admin top-up)", topUpInput),
    previewButton, status, previewArea
  );

  // Show only the fields that fit the borrower type.
  function refreshType() {
    const isMember = typeSelect.value === "Member";

    memberField.classList.toggle("hidden", !isMember);
    nameField.classList.toggle("hidden", isMember);
    contactField.classList.toggle("hidden", isMember);
    collateralField.classList.toggle("hidden", isMember);
  }

  typeSelect.addEventListener("change", refreshType);
  refreshType();

  // The amount means something different in each way of taking interest.
  interestAddedInput.addEventListener("change", () => {
    amountField.querySelector("label").firstChild.textContent =
      interestAddedInput.checked ? AMOUNT_LABEL_ADDED : AMOUNT_LABEL_DEDUCTED;
    amountInput.placeholder =
      interestAddedInput.checked ? "Amount the borrower receives" : "Amount to repay";

    // An old preview no longer matches the form.
    previewArea.replaceChildren();
    status.textContent = "";
  });

  function readForm() {
    const isMember = typeSelect.value === "Member";

    return {
      borrower: isMember ? memberSelect.value : nameInput.value,
      borrowerType: typeSelect.value,
      contact: isMember ? "" : contactInput.value,
      email: emailInput.value,
      faceAmount: Number(amountInput.value),
      frequency: frequencySelect.value,
      loanDate: dateField.value,
      collateral: isMember ? "" : collateralInput.value,
      guarantor: guarantorSelect.value,
      notes: notesInput.value,
      useAdminTopUp: topUpInput.checked,
      interestAdded: interestAddedInput.checked
    };
  }

  previewButton.addEventListener("click", async () => {
    const form = readForm();

    if (!Number.isFinite(form.faceAmount) || form.faceAmount <= 0) {
      status.textContent = "Please enter the loan amount.";
      return;
    }

    if (!form.loanDate) {
      status.textContent = "Please choose the loan date.";
      return;
    }

    previewButton.disabled = true;
    previewArea.replaceChildren();
    status.textContent = "Checking...";

    try {
      const result = await apiRequest("createLoan", {
        idToken: getIdToken(),
        loan: { ...form, preview: true }
      });

      status.textContent = "";
      previewArea.append(buildLoanPreview(result.loan, form, status, reload));

    } catch (error) {
      const message = error.message || "Could not check the loan.";

      status.textContent = "Error: " + message +
        (/Admin top-up needed/.test(message) && !form.useAdminTopUp
          ? "\nTo continue, tick \"Add the missing cash from my personal savings\" and press Preview again."
          : "");

    } finally {
      previewButton.disabled = false;
    }
  });

  return box;
}


/**
 * The preview of a loan, with the button that saves it.
 */
function buildLoanPreview(loan, form, status, reload) {
  const wrap = el("div");

  wrap.append(
    el("p", "", "Loan for " + loan.borrower + " - " + loan.frequency),
    el("p", "",
      "Repays " + peso(loan.faceAmount) + " | interest " + peso(loan.interest) +
      " | cash released " + peso(loan.released)),
    ...(loan.interestMode === "Added"
      ? [el("p", "muted",
          "Interest is ADDED to the installments: the borrower receives " +
          peso(loan.released) + " and repays " + peso(loan.faceAmount) + ".")]
      : []),
    el("p", "muted",
      "Fund cash: " + peso(loan.cashBefore) + " -> " + peso(loan.cashAfter))
  );

  // Only when the administrator adds cash for this loan.
  if (loan.adminFunded > 0) {
    wrap.append(
      el("p", "",
        "Admin top-up: " + peso(loan.adminFunded) +
        " | from the fund: " + peso(loan.fundFunded)),
      el("p", "muted",
        "Interest is split by the cash each side put in: administrator " +
        peso(loan.adminInterest) + " | members " + peso(loan.memberInterest))
    );
  }

  wrap.append(
    simpleTable(
      ["#", "Due date", "Amount"],
      loan.installments.map(item =>
        [String(item.number), niceDate(item.dueDate), peso(item.amount)])
    )
  );

  const saveButton = el("button", "", "Confirm and save loan");
  saveButton.type = "button";
  wrap.append(saveButton);

  saveButton.addEventListener("click", async () => {
    const ok = window.confirm(
      "Save this loan?\n\n" +
      "Borrower: " + loan.borrower + "\n" +
      "Cash to release: " + peso(loan.released) + "\n" +
      "Amount to repay: " + peso(loan.faceAmount) + "\n" +
      (loan.interestMode === "Added" ? "Interest: added to the installments\n" : "") +
      "Installments: " + loan.installments.length +
      (loan.adminFunded > 0
        ? "\n\nAdmin top-up: " + peso(loan.adminFunded) +
          " (from the fund: " + peso(loan.fundFunded) + ")"
        : "")
    );

    if (!ok) return;

    saveButton.disabled = true;
    status.textContent = "Saving...";

    try {
      const result = await apiRequest("createLoan", {
        idToken: getIdToken(),
        loan: { ...form, preview: false }
      });

      await reload();
      alertDone(result.message);

    } catch (error) {
      status.textContent = "Error: " + (error.message || "Could not save the loan.");
      saveButton.disabled = false;
    }
  });

  return wrap;
}

function alertDone(message) {
  window.alert(message || "Saved.");
}


/* =========================================
   LOAN LIST
========================================= */

function buildLoanList(data, reload) {
  const wrap = el("div");
  wrap.append(el("h3", "", "Loans"));

  if (data.loans.length === 0) {
    wrap.append(el("p", "muted", "No loans yet."));
    return wrap;
  }

  // Newest loan first.
  data.loans.slice().reverse().forEach(loan => {
    wrap.append(buildLoanCard(loan, reload));
  });

  return wrap;
}


function buildLoanCard(loan, reload) {
  const card = el("div", "card");

  card.append(
    el("h4", "", loan.loanId + " - " + loan.borrower +
      " (" + loan.borrowerType + ") - " + loan.status),
    el("p", "muted",
      "Loan date " + niceDate(loan.loanDate) + " | " + loan.frequency +
      " | repays " + peso(loan.faceAmount) + " | released " +
      peso(loan.released) + " | interest " + peso(loan.interest) +
      (loan.interestMode === "Added" ? " (added to installments)" : ""))
  );

  if (loan.adminFunded > 0) {
    card.append(el("p", "muted", "Admin top-up for this loan: " + peso(loan.adminFunded)));
  }

  if (loan.collateral || loan.guarantor) {
    card.append(el("p", "muted",
      (loan.collateral ? "Collateral: " + loan.collateral : "") +
      (loan.collateral && loan.guarantor ? " | " : "") +
      (loan.guarantor ? "Guarantor: " + loan.guarantor : "")));
  }

  const status = el("p", "muted");
  status.style.whiteSpace = "pre-wrap";

  card.append(buildStatementActions(loan, status));

  const dateField = dateInput(todayManila());
  const isActive = loan.status === "Active";

  if (isActive) {
    card.append(field("Date money was received", dateField));
  }

  const table = el("table");
  const head = el("tr");

  ["#", "Due date", "Amount", "Status", ""].forEach(text =>
    head.append(el("th", "", text))
  );
  table.append(head);

  const penaltyButtons = [];

  loan.installments.forEach(item => {
    const row = el("tr");
    const moved = item.timesMoved > 0
      ? " (moved " + item.timesMoved + "x)" : "";

    const dueCell = el("td", "", niceDate(item.currentDue) + moved);
    const isPending = item.status === "Pending";

    if (isPending && item.currentDue < todayManila()) {
      dueCell.className = "due-overdue";
    }

    row.append(
      el("td", "", String(item.number)),
      dueCell,
      el("td", "", peso(item.amount)),
      el("td", "", item.status + (item.paidOn ? " " + niceDate(item.paidOn) : ""))
    );

    const actions = el("td");

    if (isActive && isPending) {
      const payButton = el("button", "", "Paid");
      const penaltyButton = el("button", "", "Penalty");
      payButton.type = "button";
      penaltyButton.type = "button";

      payButton.addEventListener("click", () =>
        runPaymentAction("installment", loan, item, dateField, status, reload)
      );
      penaltyButton.addEventListener("click", () =>
        runPaymentAction("penalty", loan, item, dateField, status, reload)
      );

      actions.append(payButton, " ", penaltyButton);
      penaltyButtons.push({ button: penaltyButton, dueDate: item.currentDue });
    }

    row.append(actions);
    table.append(row);
  });

  // A penalty is only for an installment whose due date has arrived.
  function refreshPenaltyButtons() {
    penaltyButtons.forEach(item => {
      item.button.disabled = !dateField.value || dateField.value < item.dueDate;
    });
  }

  dateField.addEventListener("change", refreshPenaltyButtons);
  refreshPenaltyButtons();

  card.append(table, status);
  return card;
}


/**
 * Buttons for the loan disclosure statement.
 * - Loan with an email: "Send loan statement" (preview, confirm, send).
 * - Any loan: "Download statement" (PDF, nothing is emailed).
 * The email address is never sent from the browser; the backend
 * uses the address saved on the loan.
 */
function buildStatementActions(loan, status) {
  const row = el("p");
  const buttons = [];

  function makeButton(label, handler) {
    const button = el("button", "", label);
    button.type = "button";
    button.addEventListener("click", async () => {
      buttons.forEach(item => { item.disabled = true; });
      try {
        await handler();
      } catch (error) {
        status.textContent = "Error: " + (error.message || "Could not do that.");
      } finally {
        buttons.forEach(item => { item.disabled = false; });
      }
    });
    buttons.push(button);
    row.append(button, " ");
  }

  if (loan.hasEmail) {
    makeButton("Send loan statement", () => sendStatementByEmail(loan, status));
  }

  makeButton("Download statement", () => downloadStatement(loan, status));

  return row;
}


async function requestStatement(loan, mode, preview) {
  return apiRequest("loanStatement", {
    idToken: getIdToken(),
    statement: { loanId: loan.loanId, mode: mode, preview: preview }
  });
}


async function sendStatementByEmail(loan, status) {
  status.textContent = "Checking...";
  const preview = await requestStatement(loan, "email", true);

  const question = "Email the loan statement?\n\n" +
    loan.loanId + " - " + preview.borrower + "\n" +
    "Will be sent to: " + preview.recipient +
    (preview.alreadySentOn
      ? "\n\nNote: a statement was already sent on " + preview.alreadySentOn + "."
      : "");

  if (!window.confirm(question)) {
    status.textContent = "";
    return;
  }

  status.textContent = "Sending...";
  const result = await requestStatement(loan, "email", false);
  status.textContent = "";
  alertDone(result.message);
}


async function downloadStatement(loan, status) {
  status.textContent = "Preparing the PDF...";
  const result = await requestStatement(loan, "download", false);

  if (!result.pdfBase64) {
    throw new Error("The PDF was not returned.");
  }

  const bytes = Uint8Array.from(atob(result.pdfBase64), char => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));

  const link = document.createElement("a");
  link.href = url;
  link.download = result.fileName || (loan.loanId + "-statement.pdf");
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);

  status.textContent = "Statement downloaded.";
}


/**
 * Preview, confirm, then record an installment payment or penalty.
 */
async function runPaymentAction(kind, loan, item, dateField, status, reload) {
  if (!dateField.value) {
    status.textContent = "Please choose the date money was received.";
    return;
  }

  const payment = {
    kind: kind,
    loanId: loan.loanId,
    installmentNo: item.number,
    paymentDate: dateField.value
  };

  status.textContent = "Checking...";

  try {
    const preview = await apiRequest("recordLoanPayment", {
      idToken: getIdToken(),
      payment: { ...payment, preview: true }
    });

    const question = kind === "installment"
      ? "Record this payment?\n\n" +
        loan.borrower + " - installment " + item.number + "\n" +
        "Amount received: " + peso(preview.amount) + "\n" +
        "Date: " + niceDate(preview.paymentDate) +
        (preview.loanPaid ? "\n\nThis is the last installment: the loan will be fully paid." : "")
      : "Record this late penalty?\n\n" +
        loan.borrower + " - installment " + item.number + " (" + peso(preview.amount) + ")\n" +
        "Penalty received: " + peso(preview.penalty) + "\n" +
        "Installment moves: " + niceDate(preview.oldDueDate) +
        " -> " + niceDate(preview.newDueDate);

    if (!window.confirm(question)) {
      status.textContent = "";
      return;
    }

    status.textContent = "Saving...";

    const result = await apiRequest("recordLoanPayment", {
      idToken: getIdToken(),
      payment: { ...payment, preview: false }
    });

    await reload();
    alertDone(result.message);

  } catch (error) {
    status.textContent = "Error: " + (error.message || "Could not save.");
  }
}


export { loadLoanSection };
