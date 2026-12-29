import { useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import Modal from "../ui/Modal";
import { addManyRecords } from "../../database/db";
import { STORES } from "../../database/schema";
import {
  buildImportPreview,
  detectColumnMapping,
  extractCSVTable
} from "../../features/transactions/csvImport";
import { createId, formatCurrency } from "../../utils/format";

export default function CsvImportModal({
  open,
  onClose,
  accounts = [],
  existingTransactions = [],
  onImported
}) {
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState([]);
  const [dataRows, setDataRows] = useState([]);
  const [mapping, setMapping] = useState({
    date: -1,
    description: -1,
    debit: -1,
    credit: -1,
    amount: -1,
    type: -1
  });
  const [accountId, setAccountId] = useState(() => accounts[0]?.id || "");
  const [selectedOverrides, setSelectedOverrides] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const preview = useMemo(() => {
    if (!dataRows.length) {
      return { rows: [], newCount: 0, duplicateCount: 0, invalidCount: 0, selectedCount: 0 };
    }
    const base = buildImportPreview(dataRows, mapping, existingTransactions);
    const rows = base.rows.map((r) => {
      if (r.error) return r;
      if (selectedOverrides[r.rowIndex] !== undefined) {
        return { ...r, selected: selectedOverrides[r.rowIndex] };
      }
      return r;
    });
    return {
      ...base,
      rows,
      selectedCount: rows.filter((r) => r.selected).length
    };
  }, [dataRows, mapping, existingTransactions, selectedOverrides]);

  function resetAll() {
    setFileName("");
    setHeaders([]);
    setDataRows([]);
    setSelectedOverrides({});
    setError("");
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setSelectedOverrides({});

    try {
      const text = await file.text();
      const { headers: parsedHeaders, dataRows: parsedRows } = extractCSVTable(text);
      if (parsedHeaders.length === 0 || parsedRows.length === 0) {
        setError("No transaction rows found in this CSV file.");
        return;
      }
      setFileName(file.name);
      setHeaders(parsedHeaders);
      setDataRows(parsedRows);
      setMapping(detectColumnMapping(parsedHeaders));
      if (!accountId && accounts[0]?.id) {
        setAccountId(accounts[0].id);
      }
    } catch {
      setError("Could not read this CSV file.");
    }
  }

  function updateMapping(key, value) {
    setSelectedOverrides({});
    setMapping((prev) => ({ ...prev, [key]: Number(value) }));
  }

  function toggleRow(rowIndex, checked) {
    setSelectedOverrides((prev) => ({ ...prev, [rowIndex]: checked }));
  }

  function toggleAllValid(checked) {
    const next = {};
    for (const row of preview.rows) {
      if (!row.error) next[row.rowIndex] = checked;
    }
    setSelectedOverrides(next);
  }

  async function handleImport() {
    if (!accountId) {
      setError("Select a target account first.");
      return;
    }
    const chosen = preview.rows.filter((r) => r.selected && !r.error);
    if (chosen.length === 0) {
      setError("Select at least one valid transaction to import.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const records = chosen.map((row) => ({
        id: createId("tx"),
        title: row.title,
        amount: row.amount,
        type: row.type,
        accountId,
        toAccountId: null,
        categoryId: null,
        subcategory: "",
        date: row.date,
        notes: `Imported from ${fileName || "CSV"}`,
        paymentMethod: "bank-transfer",
        paymentDetail: "",
        tags: ["csv-import"],
        personName: "",
        createdAt: now,
        updatedAt: now
      }));

      await addManyRecords(STORES.transactions, records);
      if (onImported) await onImported(records.length);
      resetAll();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to import transactions.");
    } finally {
      setBusy(false);
    }
  }

  function renderColumnSelect(label, key) {
    return (
      <label className="csv-map-field">
        <span>{label}</span>
        <select value={mapping[key]} onChange={(e) => updateMapping(key, e.target.value)}>
          <option value={-1}>— Not mapped —</option>
          {headers.map((h, i) => (
            <option key={`${h}-${i}`} value={i}>
              {h || `Column ${i + 1}`}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Import bank statement (CSV)" size="lg">
      <div className="csv-import-body">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={handleFileChange}
        />

        <div className="csv-top-controls">
          <button
            type="button"
            className="secondary-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
          >
            <Upload size={15} />
            {fileName ? `Change file (${fileName})` : "Choose CSV file"}
          </button>

          <label className="csv-account-field">
            <span>Target account</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="muted small">
          Supports SBI, Axis, ICICI, HDFC, and standard CSV exports. Duplicate entries are automatically detected and unchecked.
        </p>

        {error && (
          <div className="alert error" role="alert">
            <AlertCircle size={15} /> {error}
          </div>
        )}

        {headers.length > 0 && (
          <>
            <div className="csv-map-grid">
              {renderColumnSelect("Date column", "date")}
              {renderColumnSelect("Description / Narration", "description")}
              {renderColumnSelect("Debit / Withdrawal", "debit")}
              {renderColumnSelect("Credit / Deposit", "credit")}
              {renderColumnSelect("Single Amount (optional)", "amount")}
              {renderColumnSelect("Cr/Dr Type (optional)", "type")}
            </div>

            <div className="csv-summary-bar">
              <span><CheckCircle2 size={14} /> <strong>{preview.newCount}</strong> new</span>
              <span className="muted"><strong>{preview.duplicateCount}</strong> duplicates skipped</span>
              {preview.invalidCount > 0 && (
                <span className="amount-expense"><strong>{preview.invalidCount}</strong> invalid</span>
              )}
              <div className="csv-select-actions">
                <button type="button" className="text-btn" onClick={() => toggleAllValid(true)}>Select all</button>
                <button type="button" className="text-btn" onClick={() => toggleAllValid(false)}>Clear</button>
              </div>
            </div>

            <div className="csv-preview-wrap">
              <table className="csv-preview-table">
                <thead>
                  <tr>
                    <th aria-label="Select" />
                    <th>Date</th>
                    <th>Description</th>
                    <th>Type</th>
                    <th className="align-right">Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 150).map((row) => (
                    <tr
                      key={row.rowIndex}
                      className={row.error ? "is-invalid" : row.isDuplicate ? "is-duplicate" : ""}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={row.selected}
                          disabled={Boolean(row.error)}
                          onChange={(e) => toggleRow(row.rowIndex, e.target.checked)}
                          aria-label={`Include row ${row.rowIndex + 1}`}
                        />
                      </td>
                      <td>{row.date || "—"}</td>
                      <td className="csv-desc-cell">{row.title}</td>
                      <td>
                        {row.error ? "—" : row.type === "income" ? "Income" : "Expense"}
                      </td>
                      <td className={`align-right ${row.type === "income" ? "amount-income" : "amount-expense"}`}>
                        {row.error ? "—" : formatCurrency(row.amount)}
                      </td>
                      <td>
                        {row.error ? (
                          <span className="csv-status invalid">{row.error}</span>
                        ) : row.isDuplicate ? (
                          <span className="csv-status dup">Duplicate</span>
                        ) : (
                          <span className="csv-status ok">New</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 150 && (
                <p className="muted small" style={{ padding: "8px 12px" }}>
                  Showing first 150 of {preview.rows.length} rows (all selected rows will be imported).
                </p>
              )}
            </div>
          </>
        )}

        {headers.length === 0 && (
          <div className="csv-empty-drop" onClick={() => fileInputRef.current?.click()} role="button" tabIndex={0}>
            <FileSpreadsheet size={28} />
            <strong>Upload a CSV bank statement</strong>
            <span className="muted small">Parsed locally inside your browser — nothing leaves your device.</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={handleImport}
            disabled={busy || preview.selectedCount === 0}
          >
            {busy ? "Importing…" : `Import ${preview.selectedCount} transaction${preview.selectedCount === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
