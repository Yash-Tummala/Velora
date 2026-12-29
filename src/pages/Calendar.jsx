import { useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  parseISO,
  subMonths
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  CheckCircle2
} from "lucide-react";
import { useApp } from "../context/AppContext";
import RecurringScheduleModal from "../components/calendar/RecurringScheduleModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import {
  buildCalendarEvents,
  getNextDueOccurrence
} from "../features/calendar/recurringEngine";
import { formatCurrency, formatDate, formatMonthLabel, getCurrentMonthISO, getTodayISO } from "../utils/format";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function Calendar() {
  const {
    state,
    dbReady,
    dbError,
    addRecurringSchedule,
    updateRecurringSchedule,
    toggleRecurringSchedule,
    deleteRecurringSchedule,
    postRecurringOccurrence
  } = useApp();

  const todayISO = getTodayISO();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthISO());
  const [selectedDay, setSelectedDay] = useState(todayISO);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [deletingSchedule, setDeletingSchedule] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [postFeedback, setPostFeedback] = useState("");
  const [postError, setPostError] = useState("");

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const eventsByDate = useMemo(
    () =>
      buildCalendarEvents({
        monthKey: selectedMonth,
        accounts: state.accounts,
        transactions: state.transactions,
        debts: state.debts,
        goals: state.goals,
        budgets: state.budgets,
        recurringSchedules: state.recurringSchedules
      }),
    [selectedMonth, state.accounts, state.transactions, state.debts, state.goals, state.budgets, state.recurringSchedules]
  );

  const calendarCells = useMemo(() => {
    const start = parseISO(`${selectedMonth}-01`);
    const end = endOfMonth(start);
    const leadingBlanks = getDay(start);
    const days = eachDayOfInterval({ start, end });
    return [
      ...Array.from({ length: leadingBlanks }, (_, i) => ({ blank: true, key: `b-${i}` })),
      ...days.map((d) => ({ blank: false, key: format(d, "yyyy-MM-dd"), dayNum: d.getDate() }))
    ];
  }, [selectedMonth]);

  const selectedDayEvents = eventsByDate.get(selectedDay) || [];

  function stepMonth(delta) {
    const base = parseISO(`${selectedMonth}-01`);
    const next = delta > 0 ? addMonths(base, 1) : subMonths(base, 1);
    setSelectedMonth(format(next, "yyyy-MM"));
    setSelectedDay(format(next, "yyyy-MM-01"));
  }

  async function handlePostDue(schedule, dueDate) {
    setPostError("");
    setPostFeedback("");
    try {
      await postRecurringOccurrence(schedule, dueDate);
      setPostFeedback(`Posted "${schedule.title}" for ${formatDate(dueDate)}.`);
    } catch (e) {
      setPostError(e.message || "Could not post entry.");
    }
  }

  async function handleConfirmDelete() {
    if (!deletingSchedule) return;
    setDeleteBusy(true);
    try {
      await deleteRecurringSchedule(deletingSchedule.id);
      setDeletingSchedule(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SCHEDULE & DEADLINES</div>
          <h1>Calendar</h1>
          <p>View transactions, repayment dates, deadlines, and duplicate-safe recurring bills.</p>
        </div>
        <button
          className="primary-button"
          onClick={() => setShowAddModal(true)}
          disabled={!dbReady || state.accounts.length === 0}
        >
          <Plus size={17} /> Add recurring
        </button>
      </section>

      {(dbError || postError) && <div className="alert error">{dbError || postError}</div>}
      {postFeedback && (
        <div className="alert success">
          <CheckCircle2 size={15} /> {postFeedback}
        </div>
      )}

      <div className="toolbar-row-split">
        <div className="month-switcher-bar">
          <button type="button" className="icon-button tiny" onClick={() => stepMonth(-1)} aria-label="Previous month">
            <ChevronLeft size={16} />
          </button>
          <strong>{formatMonthLabel(selectedMonth)}</strong>
          <button type="button" className="icon-button tiny" onClick={() => stepMonth(1)} aria-label="Next month">
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="calendar-legend">
          <span><i className="dot-income" /> Income</span>
          <span><i className="dot-expense" /> Expense</span>
          <span><i className="dot-repayment" /> Due</span>
          <span><i className="dot-deadline" /> Deadline</span>
          <span><i className="dot-recurring" /> Recurring</span>
        </div>
      </div>

      <section className="calendar-layout">
        <article className="panel calendar-panel">
          <div className="calendar-weekdays">
            {WEEKDAYS.map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>
          <div className="calendar-grid">
            {calendarCells.map((cell) => {
              if (cell.blank) return <div className="calendar-cell blank" key={cell.key} />;
              const dayEvents = eventsByDate.get(cell.key) || [];
              const isToday = cell.key === todayISO;
              const isSelected = cell.key === selectedDay;
              const distinctKinds = [...new Set(dayEvents.map((e) => e.kind))].slice(0, 4);

              return (
                <button
                  type="button"
                  key={cell.key}
                  className={`calendar-cell ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedDay(cell.key)}
                >
                  <span className="calendar-day-num">{cell.dayNum}</span>
                  {distinctKinds.length > 0 && (
                    <span className="calendar-dots">
                      {distinctKinds.map((kind) => (
                        <i key={kind} className={`dot-${kind}`} />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </article>

        <article className="panel day-events-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">SELECTED DATE</span>
              <h2>{formatDate(selectedDay)}</h2>
            </div>
            <CalendarDays size={18} className="muted-icon" />
          </div>

          {selectedDayEvents.length === 0 ? (
            <div className="category-empty">
              No transactions, due dates, or reminders on this date.
            </div>
          ) : (
            <div className="day-events-list">
              {selectedDayEvents.map((ev) => (
                <div className="day-event-row" key={ev.id}>
                  <i className={`dot-${ev.kind} event-dot`} />
                  <div className="day-event-info">
                    <strong>{ev.title}</strong>
                    <span>{ev.subtitle}</span>
                  </div>
                  {ev.amount !== undefined && (
                    <strong className="day-event-amt">{formatCurrency(ev.amount)}</strong>
                  )}
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      <div className="section-subhead">
        <span className="eyebrow">RECURRING SCHEDULES</span>
        <h2>Bills, subscriptions & salary schedules</h2>
      </div>

      {state.recurringSchedules.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Repeat size={26} />
          </div>
          <h2>No recurring schedules yet</h2>
          <p>
            Track rent, subscriptions, EMIs, or monthly salary. Future items are projected on the calendar only and never inflate your balances until posted.
          </p>
          <button
            className="primary-button"
            onClick={() => setShowAddModal(true)}
            disabled={!dbReady || state.accounts.length === 0}
          >
            <Plus size={16} /> Create first schedule
          </button>
        </section>
      ) : (
        <section className="accounts-grid">
          {state.recurringSchedules.map((sch) => {
            const isPaused = sch.status === "paused";
            const dueDate = getNextDueOccurrence(sch, state.transactions, todayISO);
            const acc = accountMap.get(sch.accountId);

            return (
              <article className={`account-card budget-card ${isPaused ? "archived" : ""}`} key={sch.id}>
                <div className="account-card-top">
                  <div className="budget-title-group">
                    <div className={`tx-icon sm ${sch.type === "income" ? "income" : sch.type === "transfer" ? "transfer" : "expense"}`}>
                      <Repeat size={15} />
                    </div>
                    <div>
                      <div className="budget-card-title">{sch.title}</div>
                      <div className="budget-card-sub">
                        {sch.frequency === "custom" ? `Every ${sch.intervalDays} days` : sch.frequency}
                        {acc ? ` · ${acc.name}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="account-card-controls">
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => toggleRecurringSchedule(sch)}
                      aria-label={isPaused ? `Resume ${sch.title}` : `Pause ${sch.title}`}
                      title={isPaused ? "Resume" : "Pause"}
                    >
                      {isPaused ? <Play size={13} /> : <Pause size={13} />}
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => setEditingSchedule(sch)}
                      aria-label={`Edit ${sch.title}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => setDeletingSchedule(sch)}
                      aria-label={`Delete ${sch.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="budget-figures">
                  <div>
                    <span>Amount</span>
                    <strong className={sch.type === "income" ? "amount-income" : sch.type === "transfer" ? "amount-transfer" : "amount-expense"}>
                      {formatCurrency(sch.amount)}
                    </strong>
                  </div>
                  <div className="align-right">
                    <span>Status</span>
                    <strong className={dueDate ? "amount-expense" : "delta-flat"}>
                      {isPaused ? "Paused" : dueDate ? `Due ${formatDate(dueDate)}` : "Up to date"}
                    </strong>
                  </div>
                </div>

                <div className="account-card-bottom">
                  <span>{(sch.postedDates || []).length} posted</span>
                  {dueDate && !isPaused ? (
                    <button
                      type="button"
                      className="primary-button sm"
                      onClick={() => handlePostDue(sch, dueDate)}
                    >
                      Post due entry
                    </button>
                  ) : (
                    <span className="muted-tip">Starts {formatDate(sch.startDate)}</span>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {showAddModal && (
        <RecurringScheduleModal
          accounts={state.accounts}
          categories={state.categories}
          onSave={addRecurringSchedule}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingSchedule && (
        <RecurringScheduleModal
          schedule={editingSchedule}
          accounts={state.accounts}
          categories={state.categories}
          onSave={(payload) => updateRecurringSchedule(editingSchedule, payload)}
          onClose={() => setEditingSchedule(null)}
        />
      )}

      {deletingSchedule && (
        <ConfirmDialog
          eyebrow="DELETE SCHEDULE"
          title={`Delete "${deletingSchedule.title}"?`}
          message="Deleting this schedule removes only future projections. Any already-posted transactions remain safely in your ledger."
          confirmLabel="Delete schedule"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingSchedule(null)}
        />
      )}
    </div>
  );
}
