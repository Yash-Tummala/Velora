import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import {
  addDebtWithLedger,
  addFriendSavingWithLedger,
  addManyRecords,
  addRecord,
  addSettlementWithLedger,
  addSplitWithLedger,
  deleteAccountIfUnused,
  deleteCategoryAndUnlink,
  deleteDebtWithLedger,
  deleteFriendSavingWithLedger,
  deleteRecord,
  deleteSettlementWithLedger,
  deleteSplitWithLedger,
  getAllRecords,
  openDatabase,
  postRecurringOccurrenceWithLedger,
  putRecord,
  updateDebtWithLedger,
  updateFriendSavingWithLedger
} from "../database/db";
import { isOccurrencePosted } from "../features/calendar/recurringEngine";
import { STORES } from "../database/schema";
import { STARTER_CATEGORIES } from "../constants/categories";
import { createId } from "../utils/format";
import {
  computeAllAccountBalances,
  computeNetWorth,
  computePortfolioTotals,
  fromMinorUnits,
  roundAmount,
  toMinorUnits,
  validateTransaction
} from "../utils/ledger";
import { needsDestinationAccount } from "../constants/transactions";
import { appReducer, initialState } from "./AppReducer";

const AppContext = createContext(null);

function normalizeStringList(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function computeGoalSavedAmount(goal) {
  const list = Array.isArray(goal?.contributions) ? goal.contributions : [];
  const totalMinor = list.reduce((sum, entry) => {
    const amt = toMinorUnits(entry.amount);
    return entry.type === "withdrawal" ? sum - amt : sum + amt;
  }, 0);
  return fromMinorUnits(Math.max(0, totalMinor));
}

export function computeDebtMetrics(debt) {
  const principalMinor = toMinorUnits(debt?.principalAmount || 0);
  const interestMinor = debt?.direction === "borrowing" ? toMinorUnits(debt?.interestAmount || 0) : 0;
  const totalDueMinor = principalMinor + interestMinor;
  const list = Array.isArray(debt?.repayments) ? debt.repayments : [];
  const repaidMinor = list.length > 0
    ? list.reduce((sum, r) => sum + toMinorUnits(r.amount), 0)
    : toMinorUnits(debt?.repaidAmount || 0);
  const outstandingMinor = Math.max(0, totalDueMinor - repaidMinor);
  const status =
    outstandingMinor === 0 && totalDueMinor > 0
      ? "settled"
      : repaidMinor > 0
        ? "partial"
        : "pending";
  return {
    principal: fromMinorUnits(principalMinor),
    interest: fromMinorUnits(interestMinor),
    totalDue: fromMinorUnits(totalDueMinor),
    repaid: fromMinorUnits(repaidMinor),
    outstanding: fromMinorUnits(outstandingMinor),
    status
  };
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState("");

  const refreshAccounts = useCallback(async () => {
    const records = await getAllRecords(STORES.accounts);
    dispatch({ type: "ACCOUNTS_LOADED", payload: records });
    return records;
  }, []);

  const refreshTransactions = useCallback(async () => {
    const records = await getAllRecords(STORES.transactions);
    dispatch({ type: "TRANSACTIONS_LOADED", payload: records });
    return records;
  }, []);

  const refreshCategories = useCallback(async () => {
    const records = await getAllRecords(STORES.categories);
    dispatch({ type: "CATEGORIES_LOADED", payload: records });
    return records;
  }, []);

  const refreshBudgets = useCallback(async () => {
    const records = await getAllRecords(STORES.budgets);
    dispatch({ type: "BUDGETS_LOADED", payload: records });
    return records;
  }, []);

  const refreshGoals = useCallback(async () => {
    const records = await getAllRecords(STORES.goals);
    dispatch({ type: "GOALS_LOADED", payload: records });
    return records;
  }, []);

  const refreshDebts = useCallback(async () => {
    const records = await getAllRecords(STORES.debts);
    dispatch({ type: "DEBTS_LOADED", payload: records });
    return records;
  }, []);

  const refreshSplits = useCallback(async () => {
    const records = await getAllRecords(STORES.splits);
    dispatch({ type: "SPLITS_LOADED", payload: records });
    return records;
  }, []);

  const refreshSettlements = useCallback(async () => {
    const records = await getAllRecords(STORES.settlements);
    dispatch({ type: "SETTLEMENTS_LOADED", payload: records });
    return records;
  }, []);

  const refreshRecurring = useCallback(async () => {
    const records = await getAllRecords(STORES.recurringSchedules);
    dispatch({ type: "RECURRING_LOADED", payload: records });
    return records;
  }, []);

  const refreshFriendSavings = useCallback(async () => {
    const records = await getAllRecords(STORES.friendSavings);
    dispatch({ type: "FRIEND_SAVINGS_LOADED", payload: records });
    return records;
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [
        accounts,
        transactions,
        categories,
        budgets,
        goals,
        debts,
        splits,
        settlements,
        recurringSchedules,
        friendSavings
      ] = await Promise.all([
        getAllRecords(STORES.accounts),
        getAllRecords(STORES.transactions),
        getAllRecords(STORES.categories),
        getAllRecords(STORES.budgets),
        getAllRecords(STORES.goals),
        getAllRecords(STORES.debts),
        getAllRecords(STORES.splits),
        getAllRecords(STORES.settlements),
        getAllRecords(STORES.recurringSchedules),
        getAllRecords(STORES.friendSavings)
      ]);
      dispatch({
        type: "DATA_LOADED",
        payload: {
          accounts,
          transactions,
          categories,
          budgets,
          goals,
          debts,
          splits,
          settlements,
          recurringSchedules,
          friendSavings
        }
      });
      setDbError("");
    } catch (error) {
      setDbError(error.message || "Unable to load local financial data.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    openDatabase()
      .then(async () => {
        if (!active) return;
        await refreshAll();
        if (active) setDbReady(true);
      })
      .catch((error) => {
        if (active) setDbError(error.message || "Unable to open local database.");
      });
    return () => {
      active = false;
    };
  }, [refreshAll]);

  // Derived, balance-safe calculations from the single centralized financial engine
  const accountBalances = useMemo(
    () => computeAllAccountBalances(state.accounts, state.transactions),
    [state.accounts, state.transactions]
  );

  const portfolioTotals = useMemo(
    () => computePortfolioTotals(state.accounts, accountBalances),
    [state.accounts, accountBalances]
  );

  const netWorthSnapshot = useMemo(() => {
    try {
      return computeNetWorth(state.accounts, state.transactions, {
        debts: state.debts,
        friendSavings: state.friendSavings
      });
    } catch {
      return null;
    }
  }, [state.accounts, state.transactions, state.debts, state.friendSavings]);

  // Account actions
  const addAccount = useCallback(async (account) => {
    const now = new Date().toISOString();
    const isCard = account.type === "credit-card";
    const record = {
      ...account,
      id: account.id || createId(),
      name: account.name.trim(),
      institution: account.institution?.trim() || "Other",
      openingBalance: roundAmount(account.openingBalance),
      creditLimit: isCard ? roundAmount(account.creditLimit || 0) : 0,
      color: account.color || "#9b82ff",
      currency: account.currency || "INR",
      status: account.status || "active",
      createdAt: account.createdAt || now,
      updatedAt: now
    };
    await addRecord(STORES.accounts, record);
    await refreshAccounts();
    return record;
  }, [refreshAccounts]);

  const updateAccount = useCallback(async (account) => {
    const isCard = account.type === "credit-card";
    const record = {
      ...account,
      name: account.name.trim(),
      institution: account.institution?.trim() || "Other",
      openingBalance: roundAmount(account.openingBalance),
      creditLimit: isCard ? roundAmount(account.creditLimit || 0) : 0,
      color: account.color || "#9b82ff",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.accounts, record);
    await refreshAccounts();
    return record;
  }, [refreshAccounts]);

  const toggleArchiveAccount = useCallback(async (account) => {
    const nextStatus = account.status === "archived" ? "active" : "archived";
    return updateAccount({ ...account, status: nextStatus });
  }, [updateAccount]);

  const deleteAccount = useCallback(async (accountId) => {
    await deleteAccountIfUnused(accountId);
    await refreshAccounts();
  }, [refreshAccounts]);

  // Transaction actions
  const normalizeTransactionPayload = useCallback((payload) => {
    const hasDestination = needsDestinationAccount(payload.type);
    const hasCategory =
      payload.type !== "transfer" &&
      payload.type !== "credit-repayment" &&
      !payload.type.startsWith("lending") &&
      !payload.type.startsWith("borrowing");
    return {
      type: payload.type,
      amount: roundAmount(payload.amount),
      date: payload.date,
      accountId: payload.accountId,
      toAccountId: hasDestination ? (payload.toAccountId || null) : null,
      categoryId: hasCategory ? (payload.categoryId || null) : null,
      subcategory: hasCategory ? (payload.subcategory?.trim() || "") : "",
      title: payload.title?.trim() || "",
      notes: payload.notes?.trim() || "",
      paymentMethod: payload.paymentMethod || null,
      paymentDetail: payload.paymentMethod ? (payload.paymentDetail?.trim() || null) : null,
      tags: normalizeStringList(payload.tags),
      personName: payload.personName?.trim() || "",
      personId: payload.personId || null,
      debtId: payload.debtId || null,
      linkedTransactionId: payload.type === "refund" ? (payload.linkedTransactionId || null) : null,
      linkedSplitId: payload.linkedSplitId || null,
      userShare:
        payload.userShare !== null && payload.userShare !== undefined && payload.userShare !== ""
          ? roundAmount(payload.userShare)
          : null,
      isSettlement: payload.type === "reimbursement" ? Boolean(payload.isSettlement) : false
    };
  }, []);

  const addTransaction = useCallback(async (payload) => {
    const normalized = normalizeTransactionPayload(payload);
    const validationError = validateTransaction(normalized, state.accounts, state.transactions);
    if (validationError) throw new Error(validationError);

    const now = new Date().toISOString();
    const record = {
      id: createId(),
      ...normalized,
      createdAt: now,
      updatedAt: now
    };
    await addRecord(STORES.transactions, record);
    await refreshTransactions();
    return record;
  }, [normalizeTransactionPayload, state.accounts, state.transactions, refreshTransactions]);

  const updateTransaction = useCallback(async (existing, payload) => {
    const normalized = normalizeTransactionPayload(payload);
    const validationError = validateTransaction(
      { ...normalized, id: existing.id },
      state.accounts,
      state.transactions
    );
    if (validationError) throw new Error(validationError);

    const record = {
      ...existing,
      ...normalized,
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.transactions, record);
    await refreshTransactions();
    return record;
  }, [normalizeTransactionPayload, state.accounts, state.transactions, refreshTransactions]);

  const deleteTransaction = useCallback(async (id) => {
    await deleteRecord(STORES.transactions, id);
    await refreshTransactions();
  }, [refreshTransactions]);

  // Category actions (now supports icon, subcategories, and archive/restore)
  const addCategory = useCallback(async ({ name, type, color, icon = "tag", subcategories = [] }) => {
    const trimmed = name?.trim();
    if (!trimmed) throw new Error("Enter a category name.");
    if (!["income", "expense"].includes(type)) throw new Error("Select income or expense.");

    const duplicate = state.categories.some(
      (c) => c.type === type && c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) throw new Error(`A "${trimmed}" ${type} category already exists.`);

    const now = new Date().toISOString();
    const record = {
      id: createId(),
      name: trimmed,
      type,
      color: color || "#9b82ff",
      icon: icon || "tag",
      subcategories: normalizeStringList(subcategories),
      status: "active",
      createdAt: now,
      updatedAt: now
    };
    await addRecord(STORES.categories, record);
    await refreshCategories();
    return record;
  }, [state.categories, refreshCategories]);

  const updateCategory = useCallback(async (existing, patch) => {
    const trimmed = (patch.name ?? existing.name)?.trim();
    const type = patch.type ?? existing.type;
    if (!trimmed) throw new Error("Enter a category name.");
    if (!["income", "expense"].includes(type)) throw new Error("Select income or expense.");

    const duplicate = state.categories.some(
      (c) => c.id !== existing.id && c.type === type && c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) throw new Error(`A "${trimmed}" ${type} category already exists.`);

    const record = {
      ...existing,
      name: trimmed,
      type,
      color: patch.color || existing.color || "#9b82ff",
      icon: patch.icon || existing.icon || "tag",
      subcategories: patch.subcategories !== undefined
        ? normalizeStringList(patch.subcategories)
        : (existing.subcategories || []),
      status: patch.status || existing.status || "active",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.categories, record);
    await refreshCategories();
    return record;
  }, [state.categories, refreshCategories]);

  const toggleArchiveCategory = useCallback(async (category) => {
    const nextStatus = category.status === "archived" ? "active" : "archived";
    return updateCategory(category, { status: nextStatus });
  }, [updateCategory]);

  const deleteCategory = useCallback(async (categoryId) => {
    await deleteCategoryAndUnlink(categoryId);
    await Promise.all([refreshCategories(), refreshTransactions()]);
  }, [refreshCategories, refreshTransactions]);

  const seedStarterCategories = useCallback(async () => {
    const existingKeys = new Set(
      state.categories.map((c) => `${c.type}:${c.name.toLowerCase()}`)
    );
    const now = new Date().toISOString();
    const toAdd = STARTER_CATEGORIES
      .filter((item) => !existingKeys.has(`${item.type}:${item.name.toLowerCase()}`))
      .map((item) => ({
        id: createId(),
        name: item.name,
        type: item.type,
        color: item.color,
        icon: item.icon || "tag",
        subcategories: item.subcategories || [],
        status: "active",
        createdAt: now,
        updatedAt: now
      }));

    if (toAdd.length === 0) return 0;
    await addManyRecords(STORES.categories, toAdd);
    await refreshCategories();
    return toAdd.length;
  }, [state.categories, refreshCategories]);

  // Budget actions
  const addBudget = useCallback(async (payload) => {
    const limit = roundAmount(payload.limitAmount);
    if (!Number.isFinite(limit) || limit <= 0) {
      throw new Error("Budget limit must be greater than zero.");
    }
    const periodType = payload.periodType === "custom" ? "custom" : "monthly";
    if (periodType === "custom" && (!payload.startDate || !payload.endDate || payload.startDate > payload.endDate)) {
      throw new Error("Select a valid custom date range.");
    }
    const now = new Date().toISOString();
    const record = {
      id: createId(),
      name: payload.name?.trim() || "",
      periodType,
      month: periodType === "monthly" ? payload.month : null,
      startDate: periodType === "custom" ? payload.startDate : null,
      endDate: periodType === "custom" ? payload.endDate : null,
      categoryId: payload.categoryId || null,
      limitAmount: limit,
      carryForward: roundAmount(payload.carryForward || 0),
      notes: payload.notes?.trim() || "",
      createdAt: now,
      updatedAt: now
    };
    await addRecord(STORES.budgets, record);
    await refreshBudgets();
    return record;
  }, [refreshBudgets]);

  const updateBudget = useCallback(async (existing, payload) => {
    const limit = roundAmount(payload.limitAmount);
    if (!Number.isFinite(limit) || limit <= 0) {
      throw new Error("Budget limit must be greater than zero.");
    }
    const periodType = payload.periodType === "custom" ? "custom" : "monthly";
    if (periodType === "custom" && (!payload.startDate || !payload.endDate || payload.startDate > payload.endDate)) {
      throw new Error("Select a valid custom date range.");
    }
    const record = {
      ...existing,
      name: payload.name?.trim() || "",
      periodType,
      month: periodType === "monthly" ? payload.month : null,
      startDate: periodType === "custom" ? payload.startDate : null,
      endDate: periodType === "custom" ? payload.endDate : null,
      categoryId: payload.categoryId || null,
      limitAmount: limit,
      carryForward: roundAmount(payload.carryForward || 0),
      notes: payload.notes?.trim() || "",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.budgets, record);
    await refreshBudgets();
    return record;
  }, [refreshBudgets]);

  const deleteBudget = useCallback(async (id) => {
    await deleteRecord(STORES.budgets, id);
    await refreshBudgets();
  }, [refreshBudgets]);

  // Savings goals actions (contributions earmark funds without double-counting assets!)
  const addGoal = useCallback(async (payload) => {
    const target = roundAmount(payload.targetAmount);
    if (!payload.name?.trim()) throw new Error("Enter a goal name.");
    if (!Number.isFinite(target) || target <= 0) {
      throw new Error("Target amount must be greater than zero.");
    }
    const now = new Date().toISOString();
    const initialSaved = roundAmount(payload.initialSaved || 0);
    const contributions = initialSaved > 0
      ? [{
          id: createId(),
          type: "deposit",
          amount: initialSaved,
          date: payload.startDate || now.slice(0, 10),
          note: "Initial earmarked balance",
          accountId: payload.accountId || null,
          createdAt: now
        }]
      : [];

    const record = {
      id: createId(),
      name: payload.name.trim(),
      targetAmount: target,
      targetDate: payload.targetDate || null,
      priority: payload.priority || "medium",
      description: payload.description?.trim() || "",
      color: payload.color || "#9b82ff",
      contributions,
      currentAmount: computeGoalSavedAmount({ contributions }),
      status: computeGoalSavedAmount({ contributions }) >= target ? "completed" : "active",
      createdAt: now,
      updatedAt: now
    };
    await addRecord(STORES.goals, record);
    await refreshGoals();
    return record;
  }, [refreshGoals]);

  const updateGoal = useCallback(async (existing, payload) => {
    const target = roundAmount(payload.targetAmount);
    if (!payload.name?.trim()) throw new Error("Enter a goal name.");
    if (!Number.isFinite(target) || target <= 0) {
      throw new Error("Target amount must be greater than zero.");
    }
    const contributions = Array.isArray(existing.contributions) ? existing.contributions : [];
    const currentAmount = computeGoalSavedAmount({ contributions });
    const record = {
      ...existing,
      name: payload.name.trim(),
      targetAmount: target,
      targetDate: payload.targetDate || null,
      priority: payload.priority || existing.priority || "medium",
      description: payload.description?.trim() || "",
      color: payload.color || existing.color || "#9b82ff",
      currentAmount,
      status: currentAmount >= target ? "completed" : "active",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.goals, record);
    await refreshGoals();
    return record;
  }, [refreshGoals]);

  const addGoalContribution = useCallback(async (goal, { type = "deposit", amount, date, note, accountId }) => {
    const cleanAmount = roundAmount(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new Error("Enter an amount greater than zero.");
    }
    const existingList = Array.isArray(goal.contributions) ? goal.contributions : [];
    const nextEntry = {
      id: createId(),
      type: type === "withdrawal" ? "withdrawal" : "deposit",
      amount: cleanAmount,
      date: date || new Date().toISOString().slice(0, 10),
      note: note?.trim() || "",
      accountId: accountId || null,
      createdAt: new Date().toISOString()
    };
    const contributions = [nextEntry, ...existingList];
    const currentAmount = computeGoalSavedAmount({ contributions });
    const record = {
      ...goal,
      contributions,
      currentAmount,
      status: currentAmount >= goal.targetAmount ? "completed" : "active",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.goals, record);
    await refreshGoals();
    return record;
  }, [refreshGoals]);

  const deleteGoalContribution = useCallback(async (goal, contributionId) => {
    const contributions = (goal.contributions || []).filter((c) => c.id !== contributionId);
    const currentAmount = computeGoalSavedAmount({ contributions });
    const record = {
      ...goal,
      contributions,
      currentAmount,
      status: currentAmount >= goal.targetAmount ? "completed" : "active",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.goals, record);
    await refreshGoals();
    return record;
  }, [refreshGoals]);

  const deleteGoal = useCallback(async (id) => {
    await deleteRecord(STORES.goals, id);
    await refreshGoals();
  }, [refreshGoals]);

  // Lending & Borrowing actions (atomic sync with linked ledger transactions)
  const addDebt = useCallback(async (payload) => {
    const direction = payload.direction === "borrowing" ? "borrowing" : "lending";
    const personName = payload.personName?.trim();
    const principalAmount = roundAmount(payload.principalAmount);
    const interestAmount = direction === "borrowing" ? roundAmount(payload.interestAmount || 0) : 0;

    if (!personName) throw new Error(direction === "lending" ? "Enter borrower name." : "Enter lender name.");
    if (!Number.isFinite(principalAmount) || principalAmount <= 0) {
      throw new Error("Principal amount must be greater than zero.");
    }
    if (interestAmount < 0) throw new Error("Interest amount cannot be negative.");

    const now = new Date().toISOString();
    const debtId = createId();
    const linkedAccountId = payload.accountId || null;
    const ledgerTxId = linkedAccountId ? createId() : null;

    const ledgerTx = linkedAccountId
      ? {
          id: ledgerTxId,
          type: direction,
          amount: principalAmount,
          date: payload.date || now.slice(0, 10),
          accountId: linkedAccountId,
          toAccountId: null,
          categoryId: null,
          subcategory: "",
          title: payload.reason?.trim()
            ? `${direction === "lending" ? "Lent to" : "Borrowed from"} ${personName}: ${payload.reason.trim()}`
            : `${direction === "lending" ? "Lent to" : "Borrowed from"} ${personName}`,
          notes: payload.notes?.trim() || "",
          paymentMethod: null,
          tags: [direction],
          personName,
          personId: null,
          debtId,
          linkedTransactionId: null,
          linkedSplitId: null,
          userShare: null,
          isSettlement: false,
          createdAt: now,
          updatedAt: now
        }
      : null;

    const debtRecord = {
      id: debtId,
      direction,
      personName,
      principalAmount,
      interestAmount,
      repayments: [],
      repaidAmount: 0,
      status: "pending",
      date: payload.date || now.slice(0, 10),
      expectedDate: payload.expectedDate || null,
      accountId: linkedAccountId,
      ledgerTransactionId: ledgerTxId,
      reason: payload.reason?.trim() || "",
      notes: payload.notes?.trim() || "",
      createdAt: now,
      updatedAt: now
    };

    await addDebtWithLedger(debtRecord, ledgerTx);
    await Promise.all([refreshDebts(), refreshTransactions()]);
    return debtRecord;
  }, [refreshDebts, refreshTransactions]);

  const updateDebt = useCallback(async (existing, payload) => {
    const personName = payload.personName?.trim();
    const principalAmount = roundAmount(payload.principalAmount);
    const interestAmount =
      existing.direction === "borrowing" ? roundAmount(payload.interestAmount || 0) : 0;

    if (!personName) throw new Error("Enter a name.");
    if (!Number.isFinite(principalAmount) || principalAmount <= 0) {
      throw new Error("Principal amount must be greater than zero.");
    }
    if (interestAmount < 0) throw new Error("Interest amount cannot be negative.");

    const now = new Date().toISOString();
    const nextAccountId = payload.accountId || null;
    let nextLedgerTxId = existing.ledgerTransactionId || null;
    let putTx = null;
    let deleteTxId = null;

    if (nextAccountId) {
      const existingTx = nextLedgerTxId
        ? state.transactions.find((t) => t.id === nextLedgerTxId)
        : null;
      nextLedgerTxId = existingTx ? existingTx.id : createId();
      putTx = {
        ...(existingTx || {
          id: nextLedgerTxId,
          toAccountId: null,
          categoryId: null,
          subcategory: "",
          paymentMethod: null,
          tags: [existing.direction],
          personId: null,
          linkedTransactionId: null,
          linkedSplitId: null,
          userShare: null,
          isSettlement: false,
          createdAt: now
        }),
        type: existing.direction,
        amount: principalAmount,
        date: payload.date || existing.date,
        accountId: nextAccountId,
        personName,
        debtId: existing.id,
        title: payload.reason?.trim()
          ? `${existing.direction === "lending" ? "Lent to" : "Borrowed from"} ${personName}: ${payload.reason.trim()}`
          : `${existing.direction === "lending" ? "Lent to" : "Borrowed from"} ${personName}`,
        notes: payload.notes?.trim() || "",
        updatedAt: now
      };
    } else if (nextLedgerTxId) {
      deleteTxId = nextLedgerTxId;
      nextLedgerTxId = null;
    }

    const temp = {
      ...existing,
      personName,
      principalAmount,
      interestAmount,
      date: payload.date || existing.date,
      expectedDate: payload.expectedDate || null,
      accountId: nextAccountId,
      ledgerTransactionId: nextLedgerTxId,
      reason: payload.reason?.trim() || "",
      notes: payload.notes?.trim() || "",
      updatedAt: now
    };
    const metrics = computeDebtMetrics(temp);
    const updatedRecord = {
      ...temp,
      repaidAmount: metrics.repaid,
      status: metrics.status
    };

    await updateDebtWithLedger(updatedRecord, { putTx, deleteTxId });
    await Promise.all([refreshDebts(), refreshTransactions()]);
    return updatedRecord;
  }, [state.transactions, refreshDebts, refreshTransactions]);

  const recordDebtRepayment = useCallback(async (debt, { amount, date, accountId, note }) => {
    const cleanAmount = roundAmount(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new Error("Enter a repayment amount greater than zero.");
    }

    const metricsBefore = computeDebtMetrics(debt);
    if (toMinorUnits(cleanAmount) > toMinorUnits(metricsBefore.outstanding)) {
      throw new Error(`Repayment exceeds the remaining balance (${metricsBefore.outstanding}).`);
    }

    const now = new Date().toISOString();
    const linkedAccountId = accountId || null;
    const txId = linkedAccountId ? createId() : null;
    const txType = debt.direction === "lending" ? "lending-repayment" : "borrowing-repayment";

    const putTx = linkedAccountId
      ? {
          id: txId,
          type: txType,
          amount: cleanAmount,
          date: date || now.slice(0, 10),
          accountId: linkedAccountId,
          toAccountId: null,
          categoryId: null,
          subcategory: "",
          title:
            debt.direction === "lending"
              ? `Repayment received from ${debt.personName}`
              : `Repayment paid to ${debt.personName}`,
          notes: note?.trim() || "",
          paymentMethod: null,
          tags: [debt.direction, "repayment"],
          personName: debt.personName,
          personId: null,
          debtId: debt.id,
          linkedTransactionId: null,
          linkedSplitId: null,
          userShare: null,
          isSettlement: false,
          createdAt: now,
          updatedAt: now
        }
      : null;

    const repaymentEntry = {
      id: createId(),
      amount: cleanAmount,
      date: date || now.slice(0, 10),
      accountId: linkedAccountId,
      note: note?.trim() || "",
      transactionId: txId,
      createdAt: now
    };

    const nextRepayments = [repaymentEntry, ...(debt.repayments || [])];
    const draft = { ...debt, repayments: nextRepayments, updatedAt: now };
    const metricsAfter = computeDebtMetrics(draft);
    const updatedRecord = {
      ...draft,
      repaidAmount: metricsAfter.repaid,
      status: metricsAfter.status
    };

    await updateDebtWithLedger(updatedRecord, { putTx });
    await Promise.all([refreshDebts(), refreshTransactions()]);
    return updatedRecord;
  }, [refreshDebts, refreshTransactions]);

  const deleteDebtRepayment = useCallback(async (debt, repaymentId) => {
    const target = (debt.repayments || []).find((r) => r.id === repaymentId);
    if (!target) return debt;

    const nextRepayments = (debt.repayments || []).filter((r) => r.id !== repaymentId);
    const draft = {
      ...debt,
      repayments: nextRepayments,
      updatedAt: new Date().toISOString()
    };
    const metrics = computeDebtMetrics(draft);
    const updatedRecord = {
      ...draft,
      repaidAmount: metrics.repaid,
      status: metrics.status
    };

    await updateDebtWithLedger(updatedRecord, { deleteTxId: target.transactionId || null });
    await Promise.all([refreshDebts(), refreshTransactions()]);
    return updatedRecord;
  }, [refreshDebts, refreshTransactions]);

  const deleteDebt = useCallback(async (debt) => {
    await deleteDebtWithLedger(debt);
    await Promise.all([refreshDebts(), refreshTransactions()]);
  }, [refreshDebts, refreshTransactions]);

  // Expense splitting & settlements (atomic sync with linked ledger transactions)
  const addSplitExpense = useCallback(async ({
    title,
    groupName = "",
    totalAmount,
    mode = "equal",
    shares = [],
    userShare = 0,
    date,
    accountId = null,
    categoryId = null,
    notes = ""
  }) => {
    const cleanTitle = title?.trim();
    if (!cleanTitle) throw new Error("Enter a description for the shared expense.");
    const amount = roundAmount(totalAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Total amount must be greater than zero.");
    }

    const now = new Date().toISOString();
    const splitId = createId();
    const payer = shares.find((p) => p.isPayer);
    const createTx = Boolean(payer?.isCurrentUser && accountId);
    const ledgerTxId = createTx ? createId() : null;
    const payerAccount = createTx ? state.accounts.find((a) => a.id === accountId) : null;
    const txType = payerAccount?.type === "credit-card" ? "credit-purchase" : "expense";

    const ledgerTx = createTx
      ? {
          id: ledgerTxId,
          type: txType,
          amount,
          userShare: roundAmount(userShare),
          date: date || now.slice(0, 10),
          accountId,
          toAccountId: null,
          categoryId: categoryId || null,
          subcategory: "",
          title: groupName.trim() ? `${cleanTitle} (${groupName.trim()})` : cleanTitle,
          notes: notes.trim(),
          paymentMethod: txType === "credit-purchase" ? "credit-card" : null,
          tags: ["split", ...(groupName.trim() ? [groupName.trim().toLowerCase().replace(/\s+/g, "-")] : [])],
          personName: "",
          personId: null,
          debtId: null,
          linkedTransactionId: null,
          linkedSplitId: splitId,
          isSettlement: false,
          createdAt: now,
          updatedAt: now
        }
      : null;

    const splitRecord = {
      id: splitId,
      title: cleanTitle,
      groupName: groupName.trim(),
      totalAmount: amount,
      mode,
      shares,
      userShare: roundAmount(userShare),
      paidByName: payer?.name || "You",
      paidByCurrentUser: Boolean(payer?.isCurrentUser),
      date: date || now.slice(0, 10),
      accountId: createTx ? accountId : null,
      categoryId: categoryId || null,
      ledgerTransactionId: ledgerTxId,
      notes: notes.trim(),
      createdAt: now,
      updatedAt: now
    };

    await addSplitWithLedger(splitRecord, ledgerTx);
    await Promise.all([refreshSplits(), refreshTransactions()]);
    return splitRecord;
  }, [state.accounts, refreshSplits, refreshTransactions]);

  const deleteSplitExpense = useCallback(async (splitRecord) => {
    await deleteSplitWithLedger(splitRecord);
    await Promise.all([refreshSplits(), refreshTransactions()]);
  }, [refreshSplits, refreshTransactions]);

  const addSettlement = useCallback(async ({
    personName,
    direction = "received",
    amount,
    date,
    accountId = null,
    note = ""
  }) => {
    const cleanName = personName?.trim();
    if (!cleanName) throw new Error("Enter the participant's name.");
    const cleanAmount = roundAmount(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new Error("Settlement amount must be greater than zero.");
    }

    const now = new Date().toISOString();
    const settlementId = createId();
    const linkedAccountId = accountId || null;
    const txId = linkedAccountId ? createId() : null;

    const ledgerTx = linkedAccountId
      ? {
          id: txId,
          type: direction === "received" ? "reimbursement" : "expense",
          amount: cleanAmount,
          userShare: direction === "paid" ? cleanAmount : null,
          isSettlement: direction === "received",
          date: date || now.slice(0, 10),
          accountId: linkedAccountId,
          toAccountId: null,
          categoryId: null,
          subcategory: "",
          title:
            direction === "received"
              ? `Split settlement received from ${cleanName}`
              : `Split settlement paid to ${cleanName}`,
          notes: note.trim(),
          paymentMethod: null,
          tags: ["split", "settlement"],
          personName: cleanName,
          personId: null,
          debtId: null,
          linkedTransactionId: null,
          linkedSplitId: settlementId,
          createdAt: now,
          updatedAt: now
        }
      : null;

    const settlementRecord = {
      id: settlementId,
      personName: cleanName,
      direction: direction === "paid" ? "paid" : "received",
      amount: cleanAmount,
      date: date || now.slice(0, 10),
      accountId: linkedAccountId,
      ledgerTransactionId: txId,
      note: note.trim(),
      createdAt: now,
      updatedAt: now
    };

    await addSettlementWithLedger(settlementRecord, ledgerTx);
    await Promise.all([refreshSettlements(), refreshTransactions()]);
    return settlementRecord;
  }, [refreshSettlements, refreshTransactions]);

  const deleteSettlement = useCallback(async (settlementRecord) => {
    await deleteSettlementWithLedger(settlementRecord);
    await Promise.all([refreshSettlements(), refreshTransactions()]);
  }, [refreshSettlements, refreshTransactions]);

  // Recurring schedule actions (duplicate-safe; future occurrences never auto-post)
  const addRecurringSchedule = useCallback(async (payload) => {
    const title = payload.title?.trim();
    const amount = roundAmount(payload.amount);
    if (!title) throw new Error("Enter a schedule title.");
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Amount must be greater than zero.");
    if (!payload.startDate) throw new Error("Select a start date.");
    if (!payload.accountId) throw new Error("Select an account.");
    if (payload.type === "transfer" && (!payload.toAccountId || payload.toAccountId === payload.accountId)) {
      throw new Error("Select a different destination account for transfers.");
    }

    const now = new Date().toISOString();
    const record = {
      id: createId(),
      title,
      type: payload.type || "expense",
      amount,
      accountId: payload.accountId,
      toAccountId: payload.type === "transfer" ? payload.toAccountId : null,
      categoryId: payload.type === "transfer" ? null : (payload.categoryId || null),
      frequency: payload.frequency || "monthly",
      intervalDays: payload.frequency === "custom" ? Math.max(1, Number(payload.intervalDays) || 1) : null,
      startDate: payload.startDate,
      endDate: payload.endDate || null,
      notes: payload.notes?.trim() || "",
      status: "active",
      postedDates: [],
      createdAt: now,
      updatedAt: now
    };
    await addRecord(STORES.recurringSchedules, record);
    await refreshRecurring();
    return record;
  }, [refreshRecurring]);

  const updateRecurringSchedule = useCallback(async (existing, payload) => {
    const title = payload.title?.trim();
    const amount = roundAmount(payload.amount);
    if (!title) throw new Error("Enter a schedule title.");
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Amount must be greater than zero.");

    const record = {
      ...existing,
      title,
      type: payload.type || existing.type,
      amount,
      accountId: payload.accountId || existing.accountId,
      toAccountId: (payload.type || existing.type) === "transfer" ? (payload.toAccountId || null) : null,
      categoryId: (payload.type || existing.type) === "transfer" ? null : (payload.categoryId || null),
      frequency: payload.frequency || existing.frequency,
      intervalDays: (payload.frequency || existing.frequency) === "custom"
        ? Math.max(1, Number(payload.intervalDays) || 1)
        : null,
      startDate: payload.startDate || existing.startDate,
      endDate: payload.endDate || null,
      notes: payload.notes?.trim() || "",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.recurringSchedules, record);
    await refreshRecurring();
    return record;
  }, [refreshRecurring]);

  const toggleRecurringSchedule = useCallback(async (schedule) => {
    const record = {
      ...schedule,
      status: schedule.status === "paused" ? "active" : "paused",
      updatedAt: new Date().toISOString()
    };
    await putRecord(STORES.recurringSchedules, record);
    await refreshRecurring();
    return record;
  }, [refreshRecurring]);

  const deleteRecurringSchedule = useCallback(async (id) => {
    await deleteRecord(STORES.recurringSchedules, id);
    await refreshRecurring();
  }, [refreshRecurring]);

  const postRecurringOccurrence = useCallback(async (schedule, dateISO) => {
    if (isOccurrencePosted(schedule, dateISO, state.transactions)) {
      throw new Error(`An entry for ${dateISO} has already been posted.`);
    }
    const now = new Date().toISOString();
    const ledgerTx = {
      id: createId(),
      type: schedule.type,
      amount: roundAmount(schedule.amount),
      date: dateISO,
      accountId: schedule.accountId,
      toAccountId: schedule.type === "transfer" ? (schedule.toAccountId || null) : null,
      categoryId: schedule.type === "transfer" ? null : (schedule.categoryId || null),
      subcategory: "",
      title: schedule.title,
      notes: schedule.notes || "",
      paymentMethod: "auto-debit",
      tags: ["recurring"],
      personName: "",
      personId: null,
      debtId: null,
      linkedTransactionId: null,
      linkedSplitId: null,
      recurringScheduleId: schedule.id,
      userShare: null,
      isSettlement: false,
      createdAt: now,
      updatedAt: now
    };
    const postedDates = [...new Set([...(schedule.postedDates || []), dateISO])].sort();
    const updatedSchedule = {
      ...schedule,
      postedDates,
      updatedAt: now
    };
    await postRecurringOccurrenceWithLedger(updatedSchedule, ledgerTx);
    await Promise.all([refreshRecurring(), refreshTransactions()]);
    return ledgerTx;
  }, [state.transactions, refreshRecurring, refreshTransactions]);

  // Friends' custodial savings held inside your accounts (deducted from your money & Net Worth)
  const computeHeldTotal = (entries) => {
    const netMinor = (entries || []).reduce((sum, e) => {
      const amt = toMinorUnits(e.amount);
      return e.type === "withdrawal" ? sum - amt : sum + amt;
    }, 0);
    return fromMinorUnits(Math.max(0, netMinor));
  };

  const addFriendSaving = useCallback(async ({
    friendName,
    accountId,
    amount,
    date,
    alreadyInBalance = false,
    notes = ""
  }) => {
    const cleanName = friendName?.trim();
    if (!cleanName) throw new Error("Enter your friend's name.");
    if (!accountId) throw new Error("Select the account holding this money.");
    const cleanAmount = roundAmount(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new Error("Enter an amount greater than zero.");
    }

    const now = new Date().toISOString();
    const recordId = createId();
    const entryId = createId();
    const ledgerTxId = alreadyInBalance ? null : createId();
    const entryDate = date || now.slice(0, 10);

    const ledgerTx = ledgerTxId
      ? {
          id: ledgerTxId,
          type: "custodial-deposit",
          amount: cleanAmount,
          date: entryDate,
          accountId,
          toAccountId: null,
          categoryId: null,
          subcategory: "",
          title: `Friend's saving held: ${cleanName}`,
          notes: notes.trim(),
          paymentMethod: null,
          tags: ["friend-saving"],
          personName: cleanName,
          personId: null,
          debtId: null,
          linkedTransactionId: null,
          linkedSplitId: null,
          friendSavingId: recordId,
          userShare: null,
          isSettlement: false,
          createdAt: now,
          updatedAt: now
        }
      : null;

    const entries = [
      {
        id: entryId,
        type: "deposit",
        amount: cleanAmount,
        date: entryDate,
        note: alreadyInBalance ? "Already included in opening/current balance" : "Deposited into account",
        ledgerTransactionId: ledgerTxId,
        createdAt: now
      }
    ];

    const record = {
      id: recordId,
      friendName: cleanName,
      accountId,
      entries,
      currentHeld: cleanAmount,
      notes: notes.trim(),
      createdAt: now,
      updatedAt: now
    };

    await addFriendSavingWithLedger(record, ledgerTx);
    await Promise.all([refreshFriendSavings(), refreshTransactions()]);
    return record;
  }, [refreshFriendSavings, refreshTransactions]);

  const updateFriendSaving = useCallback(async (existing, { friendName, accountId, notes }) => {
    const cleanName = friendName?.trim();
    if (!cleanName) throw new Error("Enter your friend's name.");
    if (!accountId) throw new Error("Select the account holding this money.");
    const record = {
      ...existing,
      friendName: cleanName,
      accountId,
      notes: notes?.trim() || "",
      updatedAt: new Date().toISOString()
    };
    await updateFriendSavingWithLedger(record);
    await refreshFriendSavings();
    return record;
  }, [refreshFriendSavings]);

  const addFriendSavingEntry = useCallback(async (existing, {
    type = "deposit",
    amount,
    date,
    note = "",
    syncLedger = true
  }) => {
    const cleanAmount = roundAmount(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new Error("Enter an amount greater than zero.");
    }
    const currentHeld = computeHeldTotal(existing.entries);
    if (type === "withdrawal" && toMinorUnits(cleanAmount) > toMinorUnits(currentHeld)) {
      throw new Error(`Cannot return more than the currently held balance (${currentHeld}).`);
    }

    const now = new Date().toISOString();
    const entryDate = date || now.slice(0, 10);
    const txId = syncLedger ? createId() : null;

    const putTx = syncLedger
      ? {
          id: txId,
          type: type === "withdrawal" ? "custodial-withdrawal" : "custodial-deposit",
          amount: cleanAmount,
          date: entryDate,
          accountId: existing.accountId,
          toAccountId: null,
          categoryId: null,
          subcategory: "",
          title:
            type === "withdrawal"
              ? `Returned saving to ${existing.friendName}`
              : `Friend's saving added: ${existing.friendName}`,
          notes: note.trim(),
          paymentMethod: null,
          tags: ["friend-saving"],
          personName: existing.friendName,
          personId: null,
          debtId: null,
          linkedTransactionId: null,
          linkedSplitId: null,
          friendSavingId: existing.id,
          userShare: null,
          isSettlement: false,
          createdAt: now,
          updatedAt: now
        }
      : null;

    const entry = {
      id: createId(),
      type: type === "withdrawal" ? "withdrawal" : "deposit",
      amount: cleanAmount,
      date: entryDate,
      note: note.trim(),
      ledgerTransactionId: txId,
      createdAt: now
    };

    const entries = [entry, ...(existing.entries || [])];
    const record = {
      ...existing,
      entries,
      currentHeld: computeHeldTotal(entries),
      updatedAt: now
    };

    await updateFriendSavingWithLedger(record, { putTx });
    await Promise.all([refreshFriendSavings(), refreshTransactions()]);
    return record;
  }, [refreshFriendSavings, refreshTransactions]);

  const deleteFriendSavingEntry = useCallback(async (existing, entryId) => {
    const target = (existing.entries || []).find((e) => e.id === entryId);
    if (!target) return existing;
    const entries = (existing.entries || []).filter((e) => e.id !== entryId);
    const record = {
      ...existing,
      entries,
      currentHeld: computeHeldTotal(entries),
      updatedAt: new Date().toISOString()
    };
    await updateFriendSavingWithLedger(record, { deleteTxId: target.ledgerTransactionId || null });
    await Promise.all([refreshFriendSavings(), refreshTransactions()]);
    return record;
  }, [refreshFriendSavings, refreshTransactions]);

  const deleteFriendSaving = useCallback(async (record) => {
    await deleteFriendSavingWithLedger(record);
    await Promise.all([refreshFriendSavings(), refreshTransactions()]);
  }, [refreshFriendSavings, refreshTransactions]);

  const value = useMemo(() => ({
    state,
    dispatch,
    dbReady,
    dbError,
    accountBalances,
    portfolioTotals,
    netWorthSnapshot,
    refreshAll,
    refreshAccounts,
    refreshTransactions,
    refreshCategories,
    refreshBudgets,
    refreshGoals,
    refreshDebts,
    refreshSplits,
    refreshSettlements,
    refreshRecurring,
    refreshFriendSavings,
    addAccount,
    updateAccount,
    toggleArchiveAccount,
    deleteAccount,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    toggleArchiveCategory,
    deleteCategory,
    seedStarterCategories,
    addBudget,
    updateBudget,
    deleteBudget,
    addGoal,
    updateGoal,
    addGoalContribution,
    deleteGoalContribution,
    deleteGoal,
    addDebt,
    updateDebt,
    recordDebtRepayment,
    deleteDebtRepayment,
    deleteDebt,
    addSplitExpense,
    deleteSplitExpense,
    addSettlement,
    deleteSettlement,
    addRecurringSchedule,
    updateRecurringSchedule,
    toggleRecurringSchedule,
    deleteRecurringSchedule,
    postRecurringOccurrence,
    addFriendSaving,
    updateFriendSaving,
    addFriendSavingEntry,
    deleteFriendSavingEntry,
    deleteFriendSaving
  }), [
    state,
    dbReady,
    dbError,
    accountBalances,
    portfolioTotals,
    netWorthSnapshot,
    refreshAll,
    refreshAccounts,
    refreshTransactions,
    refreshCategories,
    refreshBudgets,
    refreshGoals,
    refreshDebts,
    refreshSplits,
    refreshSettlements,
    refreshRecurring,
    refreshFriendSavings,
    addAccount,
    updateAccount,
    toggleArchiveAccount,
    deleteAccount,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    toggleArchiveCategory,
    deleteCategory,
    seedStarterCategories,
    addBudget,
    updateBudget,
    deleteBudget,
    addGoal,
    updateGoal,
    addGoalContribution,
    deleteGoalContribution,
    deleteGoal,
    addDebt,
    updateDebt,
    recordDebtRepayment,
    deleteDebtRepayment,
    deleteDebt,
    addSplitExpense,
    deleteSplitExpense,
    addSettlement,
    deleteSettlement,
    addRecurringSchedule,
    updateRecurringSchedule,
    toggleRecurringSchedule,
    deleteRecurringSchedule,
    postRecurringOccurrence,
    addFriendSaving,
    updateFriendSaving,
    addFriendSavingEntry,
    deleteFriendSavingEntry,
    deleteFriendSaving
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider.");
  return context;
}
