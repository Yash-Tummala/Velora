import { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X
} from "lucide-react";
import { useApp } from "../context/AppContext";
import CategoryIcon from "../components/categories/CategoryIcon";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Modal from "../components/ui/Modal";
import { CATEGORY_COLORS, CATEGORY_ICON_KEYS } from "../constants/categories";
import { formatCurrency, getCurrentMonthISO } from "../utils/format";
import { computeFlowSummary, countTransactionsForCategory } from "../utils/ledger";

function CategoryFormModal({ category = null, defaultType = "expense", onSave, onClose }) {
  const isEditing = Boolean(category);
  const [name, setName] = useState(category?.name || "");
  const [type, setType] = useState(category?.type || defaultType);
  const [color, setColor] = useState(category?.color || CATEGORY_COLORS[0]);
  const [icon, setIcon] = useState(category?.icon || "tag");
  const [subInput, setSubInput] = useState("");
  const [subcategories, setSubcategories] = useState(category?.subcategories || []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function addSubcategory() {
    const clean = subInput.trim();
    if (!clean) return;
    if (subcategories.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSubInput("");
      return;
    }
    setSubcategories((prev) => [...prev, clean]);
    setSubInput("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");
    if (!name.trim()) return setError("Enter a category name.");
    setSaving(true);
    try {
      await onSave({ name: name.trim(), type, color, icon, subcategories });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this category.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={isEditing ? "EDIT CATEGORY" : "NEW CATEGORY"}
      title={isEditing ? "Edit category" : "Add category"}
      onClose={onClose}
      size="lg"
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="segmented-control">
          <button
            type="button"
            className={type === "expense" ? "active expense" : ""}
            onClick={() => setType("expense")}
            disabled={isEditing}
          >
            Expense
          </button>
          <button
            type="button"
            className={type === "income" ? "active income" : ""}
            onClick={() => setType("income")}
            disabled={isEditing}
          >
            Income
          </button>
        </div>

        <label>
          Category name
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={type === "expense" ? "e.g. Groceries" : "e.g. Freelance"}
          />
        </label>

        <label>
          Color
          <div className="color-picker-row">
            {CATEGORY_COLORS.map((swatch) => (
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
        </label>

        <label>
          Icon
          <div className="icon-picker-grid">
            {CATEGORY_ICON_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className={`icon-picker-btn ${icon === key ? "selected" : ""}`}
                onClick={() => setIcon(key)}
                title={key}
                aria-label={`Icon ${key}`}
              >
                <CategoryIcon name={key} size={16} />
              </button>
            ))}
          </div>
        </label>

        <div className="field-group">
          <label htmlFor="subcat-input">Subcategories (optional)</label>
          <div className="quick-category-box">
            <input
              id="subcat-input"
              value={subInput}
              onChange={(e) => setSubInput(e.target.value)}
              placeholder="e.g. Coffee, Dining out…"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSubcategory();
                }
              }}
            />
            <button type="button" className="secondary-button sm" onClick={addSubcategory}>
              <Plus size={14} /> Add
            </button>
          </div>
          {subcategories.length > 0 && (
            <div className="tag-row">
              {subcategories.map((sub) => (
                <span className="tag-chip removable" key={sub}>
                  {sub}
                  <button
                    type="button"
                    onClick={() => setSubcategories((prev) => prev.filter((s) => s !== sub))}
                    aria-label={`Remove ${sub}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : "Save category"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Categories() {
  const {
    state,
    dbReady,
    dbError,
    addCategory,
    updateCategory,
    toggleArchiveCategory,
    deleteCategory,
    seedStarterCategories
  } = useApp();

  const [activeType, setActiveType] = useState("expense");
  const [showArchived, setShowArchived] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [deletingCat, setDeletingCat] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const monthKey = getCurrentMonthISO();

  const archivedCount = useMemo(
    () => state.categories.filter((c) => c.status === "archived").length,
    [state.categories]
  );

  const visibleCategories = useMemo(
    () =>
      state.categories
        .filter((c) => c.type === activeType && (showArchived || c.status !== "archived"))
        .sort((a, b) => {
          const aArch = a.status === "archived";
          const bArch = b.status === "archived";
          if (aArch !== bArch) return aArch ? 1 : -1;
          return a.name.localeCompare(b.name);
        }),
    [state.categories, activeType, showArchived]
  );

  async function handleSeed() {
    setError("");
    setFeedback("");
    try {
      const count = await seedStarterCategories();
      setFeedback(
        count > 0
          ? `Added ${count} suggested ${count === 1 ? "category" : "categories"}.`
          : "All suggested categories are already present."
      );
    } catch (e) {
      setError(e.message || "Could not load starter categories.");
    }
  }

  async function handleConfirmDelete() {
    if (!deletingCat) return;
    setDeleteBusy(true);
    try {
      await deleteCategory(deletingCat.id);
      setDeletingCat(null);
    } catch (e) {
      setError(e.message || "Could not delete category.");
    } finally {
      setDeleteBusy(false);
    }
  }

  const deleteUsageCount = deletingCat
    ? countTransactionsForCategory(deletingCat.id, state.transactions)
    : 0;

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">ORGANIZE YOUR LEDGER</div>
          <h1>Categories</h1>
          <p>Customize income & expense categories, subcategories, icons, and colors.</p>
        </div>
        <div className="heading-actions">
          <button className="secondary-button" onClick={handleSeed} disabled={!dbReady}>
            <Sparkles size={15} /> <span>Add starter list</span>
          </button>
          <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
            <Plus size={17} /> <span>Add category</span>
          </button>
        </div>
      </section>

      {(dbError || error) && <div className="alert error">{dbError || error}</div>}
      {feedback && (
        <div className="alert success">
          <Check size={14} /> {feedback}
        </div>
      )}

      <div className="toolbar-row-split">
        <div className="segmented-control compact-seg">
          <button
            type="button"
            className={activeType === "expense" ? "active expense" : ""}
            onClick={() => setActiveType("expense")}
          >
            Expense ({state.categories.filter((c) => c.type === "expense" && c.status !== "archived").length})
          </button>
          <button
            type="button"
            className={activeType === "income" ? "active income" : ""}
            onClick={() => setActiveType("income")}
          >
            Income ({state.categories.filter((c) => c.type === "income" && c.status !== "archived").length})
          </button>
        </div>

        {archivedCount > 0 && (
          <button
            type="button"
            className={`pill-toggle ${showArchived ? "active" : ""}`}
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? `Showing archived (${archivedCount})` : `Show archived (${archivedCount})`}
          </button>
        )}
      </div>

      {visibleCategories.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Tag size={26} />
          </div>
          <h2>No {activeType} categories yet</h2>
          <p>
            Create custom categories with icons and subcategories, or click <strong>Add starter list</strong> to insert the suggested list from the spec.
          </p>
          <div className="inline-actions">
            <button className="secondary-button" onClick={handleSeed} disabled={!dbReady}>
              <Sparkles size={15} /> Add starter list
            </button>
            <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
              <Plus size={16} /> Create category
            </button>
          </div>
        </section>
      ) : (
        <section className="accounts-grid">
          {visibleCategories.map((cat) => {
            const isArchived = cat.status === "archived";
            const totalEntries = countTransactionsForCategory(cat.id, state.transactions);
            const monthTxs = state.transactions.filter(
              (t) => t.categoryId === cat.id && t.date?.startsWith(monthKey)
            );
            const monthFlow = computeFlowSummary(monthTxs);
            const monthTotal = cat.type === "income" ? monthFlow.income : monthFlow.expenses;

            return (
              <article className={`account-card ${isArchived ? "archived" : ""}`} key={cat.id}>
                <div className="account-card-top">
                  <div
                    className="account-symbol"
                    style={{ color: cat.color || "#9b82ff", background: `${cat.color || "#9b82ff"}20` }}
                  >
                    <CategoryIcon name={cat.icon} size={18} />
                  </div>
                  <div className="account-card-controls">
                    {isArchived && <span className="account-status archived">archived</span>}
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => setEditingCat(cat)}
                      aria-label={`Edit ${cat.name}`}
                      title="Edit"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => toggleArchiveCategory(cat)}
                      aria-label={isArchived ? `Restore ${cat.name}` : `Archive ${cat.name}`}
                      title={isArchived ? "Restore" : "Archive"}
                    >
                      {isArchived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => setDeletingCat(cat)}
                      aria-label={`Delete ${cat.name}`}
                      title="Delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="account-card-name">{cat.name}</div>
                <div className="account-institution">
                  {totalEntries} {totalEntries === 1 ? "entry" : "entries"} total
                </div>

                {Array.isArray(cat.subcategories) && cat.subcategories.length > 0 && (
                  <div className="tag-row subcat-list">
                    {cat.subcategories.map((sub) => (
                      <span className="meta-chip" key={sub}>
                        {sub}
                      </span>
                    ))}
                  </div>
                )}

                <div className="account-card-bottom">
                  <span>This month</span>
                  <strong className={monthTotal > 0 ? (cat.type === "income" ? "amount-income" : "amount-expense") : ""}>
                    {formatCurrency(monthTotal)}
                  </strong>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {showAddModal && (
        <CategoryFormModal
          defaultType={activeType}
          onSave={addCategory}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingCat && (
        <CategoryFormModal
          category={editingCat}
          onSave={(patch) => updateCategory(editingCat, patch)}
          onClose={() => setEditingCat(null)}
        />
      )}

      {deletingCat && (
        <ConfirmDialog
          eyebrow="DELETE CATEGORY"
          title={`Delete "${deletingCat.name}"?`}
          message={
            deleteUsageCount > 0
              ? `${deleteUsageCount} transaction${deleteUsageCount === 1 ? "" : "s"} use this category and will be kept safely as uncategorized (balances remain untouched).`
              : "This category is unused and will be permanently removed."
          }
          confirmLabel="Delete category"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingCat(null)}
        />
      )}
    </div>
  );
}
