/**
 * Safe CSV & file download utilities (RFC-4180 compliant + formula-injection safe).
 */

function escapeCSVCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCSV(headers, rows) {
  const headerLine = headers.map(escapeCSVCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCSVCell).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}

export function downloadBlob(content, filename, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTransactionsToCSV(transactions = [], accounts = [], categories = []) {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const headers = [
    "Date",
    "Title",
    "Type",
    "Amount",
    "Account",
    "To Account",
    "Category",
    "Subcategory",
    "Payment Method",
    "Person",
    "Tags",
    "Notes"
  ];

  const rows = transactions.map((tx) => [
    tx.date || "",
    tx.title || "",
    tx.type || "",
    tx.amount ?? 0,
    accountMap.get(tx.accountId) || "",
    tx.toAccountId ? (accountMap.get(tx.toAccountId) || "") : "",
    tx.categoryId ? (categoryMap.get(tx.categoryId) || "") : "",
    tx.subcategory || "",
    tx.paymentMethod || "",
    tx.personName || "",
    Array.isArray(tx.tags) ? tx.tags.join("; ") : "",
    tx.notes || ""
  ]);

  const csv = toCSV(headers, rows);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(csv, `velora-transactions-${stamp}.csv`, "text/csv;charset=utf-8");
}

export function exportAccountsToCSV(accounts = [], accountBalances = new Map()) {
  const headers = [
    "Name",
    "Institution",
    "Type",
    "Status",
    "Currency",
    "Opening Balance",
    "Current Balance / Owed",
    "Credit Limit",
    "Opening Date"
  ];

  const rows = accounts.map((acc) => {
    const bal = accountBalances.get(acc.id);
    return [
      acc.name,
      acc.institution || "",
      acc.type,
      acc.status,
      acc.currency || "INR",
      acc.openingBalance ?? 0,
      bal ? bal.currentBalance : acc.openingBalance ?? 0,
      acc.creditLimit || 0,
      acc.openingDate || ""
    ];
  });

  const csv = toCSV(headers, rows);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(csv, `velora-accounts-${stamp}.csv`, "text/csv;charset=utf-8");
}

export function exportMonthlyReportToCSV(monthlySeries = []) {
  const headers = ["Month", "Income", "Net Expenses", "Net Savings", "Transfers", "Credit Repayments"];
  const rows = monthlySeries.map((m) => [
    m.fullLabel || m.monthKey,
    m.income,
    m.expenses,
    m.savings,
    m.transfers,
    m.creditRepayments
  ]);
  const csv = toCSV(headers, rows);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(csv, `velora-monthly-report-${stamp}.csv`, "text/csv;charset=utf-8");
}
