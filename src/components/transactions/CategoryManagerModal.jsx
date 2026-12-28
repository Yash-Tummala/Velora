import { useMemo, useState } from "react";
import { Pencil, Plus, Sparkles, Trash2, Check, X } from "lucide-react";
import Modal from "../ui/Modal";
import { CATEGORY_COLORS } from "../../constants/categories";
import { countTransactionsForCategory } from "../../utils/ledger";

export default function CategoryManagerModal({
  categories,
  transactions,
  onAdd,
  onUpdate,
  onDelete,
  onSeedStarters,
  onClose
}) {
  const [activeType, setActiveType] = useState("expense");
  const [name, setName] = useState("");
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(CATEGORY_COLORS[0]);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const filtered = useMemo(
    () =>
      categories
        .filter((c) => c.type === activeType)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories, activeType]
  );

  async function handleCreate(event) {
    event.preventDefault();
    setError("");
    setFeedback("");
    if (!name.trim()) return setError("Enter a category name.");
    setBusy(true);
    try {
      await onAdd({ name: name.trim(), type: activeType, color });
      setName("");
      setFeedback("Category added.");
    } catch (e) {
      setError(e.message || "Could not add category.");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(cat) {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color || CATEGORY_COLORS[0]);
    setError("");
    setFeedback("");
  }

  async function saveEdit(cat) {
    setError("");
    setFeedback("");
    if (!editName.trim()) return setError("Category name cannot be empty.");
    setBusy(true);
    try {
      await onUpdate(cat, { name: editName.trim(), type: cat.type, color: editColor });
      setEditingId(null);
      setFeedback("Category updated.");
    } catch (e) {
      setError(e.message || "Could not update category.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(cat) {
    setError("");
    setFeedback("");
    setBusy(true);
    try {
      await onDelete(cat.id);
      setPendingDelete(null);
      setFeedback("Category removed.");
    } catch (e) {
      setError(e.message || "Could not delete category.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSeedStarters() {
    setError("");
    setFeedback("");
    setBusy(true);
    try {
      const addedCount = await onSeedStarters();
      setFeedback(
        addedCount > 0
          ? `Added ${addedCount} starter ${addedCount === 1 ? "category" : "categories"}.`
          : "All starter categories are already in your list."
      );
    } catch (e) {
      setError(e.message || "Could not add starter categories.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal eyebrow="TRANSACTION CATEGORIES" title="Manage categories" onClose={onClose} size="lg">
      <div className="segmented-control">
        <button
          type="button"
          className={activeType === "expense" ? "active expense" : ""}
          onClick={() => {
            setActiveType("expense");
            setEditingId(null);
            setError("");
            setFeedback("");
          }}
        >
          Expense ({categories.filter((c) => c.type === "expense").length})
        </button>
        <button
          type="button"
          className={activeType === "income" ? "active income" : ""}
          onClick={() => {
            setActiveType("income");
            setEditingId(null);
            setError("");
            setFeedback("");
          }}
        >
          Income ({categories.filter((c) => c.type === "income").length})
        </button>
      </div>

      <form className="category-add-form" onSubmit={handleCreate}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`New ${activeType} category (e.g. ${activeType === "expense" ? "Groceries" : "Salary"})`}
        />
        <div className="color-picker-row" aria-label="Category color">
          {CATEGORY_COLORS.slice(0, 6).map((swatch) => (
            <button
              key={swatch}
              type="button"
              className={`color-swatch ${color === swatch ? "selected" : ""}`}
              style={{ background: swatch }}
              onClick={() => setColor(swatch)}
              aria-label={`Color ${swatch}`}
            />
          ))}
        </div>
        <button className="primary-button" disabled={busy}>
          <Plus size={16} /> Add
        </button>
      </form>

      <div className="category-utility-bar">
        <span className="muted-note">
          Categories organize your ledger. Deleting a category keeps its transactions as uncategorized.
        </span>
        <button type="button" className="secondary-button sm" onClick={handleSeedStarters} disabled={busy}>
          <Sparkles size={14} /> Add starter list
        </button>
      </div>

      {error && <div className="form-error">{error}</div>}
      {feedback && <div className="form-success">{feedback}</div>}

      {filtered.length === 0 ? (
        <div className="category-empty">
          No {activeType} categories yet. Add one above or load the optional starter list.
        </div>
      ) : (
        <div className="category-list">
          {filtered.map((cat) => {
            const txCount = countTransactionsForCategory(cat.id, transactions);
            const isEditing = editingId === cat.id;
            const isDeleting = pendingDelete?.id === cat.id;

            return (
              <div className="category-item" key={cat.id}>
                {isEditing ? (
                  <div className="category-edit-row">
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      autoFocus
                    />
                    <div className="color-picker-row compact">
                      {CATEGORY_COLORS.slice(0, 6).map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          className={`color-swatch sm ${editColor === swatch ? "selected" : ""}`}
                          style={{ background: swatch }}
                          onClick={() => setEditColor(swatch)}
                          aria-label={`Color ${swatch}`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="icon-button tiny accent"
                      onClick={() => saveEdit(cat)}
                      disabled={busy}
                      aria-label="Save category"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => setEditingId(null)}
                      disabled={busy}
                      aria-label="Cancel edit"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : isDeleting ? (
                  <div className="category-delete-confirm">
                    <span>
                      Delete <strong>{cat.name}</strong>
                      {txCount > 0
                        ? `? ${txCount} transaction${txCount === 1 ? "" : "s"} will become uncategorized.`
                        : "?"}
                    </span>
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="secondary-button sm"
                        onClick={() => setPendingDelete(null)}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="danger-button sm"
                        onClick={() => confirmDelete(cat)}
                        disabled={busy}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="category-info">
                      <span className="category-dot" style={{ background: cat.color || "#9b82ff" }} />
                      <strong>{cat.name}</strong>
                      <span className="category-usage">
                        {txCount} {txCount === 1 ? "entry" : "entries"}
                      </span>
                    </div>
                    <div className="inline-actions">
                      <button
                        type="button"
                        className="icon-button tiny"
                        onClick={() => startEdit(cat)}
                        aria-label={`Edit ${cat.name}`}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-button tiny danger"
                        onClick={() => setPendingDelete(cat)}
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
