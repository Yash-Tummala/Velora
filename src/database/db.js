import { DB_NAME, DB_VERSION, STORES } from "./schema";

let databasePromise;
let cachedVersion = 0;

function ensureIndex(store, indexName, keyPath, options = { unique: false }) {
  if (!store.indexNames.contains(indexName)) {
    store.createIndex(indexName, keyPath, options);
  }
}

function ensureAllStoresAndIndexes(db, tx) {
  let accountsStore;
  if (!db.objectStoreNames.contains(STORES.accounts)) {
    accountsStore = db.createObjectStore(STORES.accounts, { keyPath: "id" });
  } else {
    accountsStore = tx.objectStore(STORES.accounts);
  }
  ensureIndex(accountsStore, "by-name", "name");
  ensureIndex(accountsStore, "by-status", "status");

  let transactionsStore;
  if (!db.objectStoreNames.contains(STORES.transactions)) {
    transactionsStore = db.createObjectStore(STORES.transactions, { keyPath: "id" });
  } else {
    transactionsStore = tx.objectStore(STORES.transactions);
  }
  ensureIndex(transactionsStore, "by-date", "date");
  ensureIndex(transactionsStore, "by-account", "accountId");
  ensureIndex(transactionsStore, "by-to-account", "toAccountId");
  ensureIndex(transactionsStore, "by-type", "type");
  ensureIndex(transactionsStore, "by-category", "categoryId");

  let categoriesStore;
  if (!db.objectStoreNames.contains(STORES.categories)) {
    categoriesStore = db.createObjectStore(STORES.categories, { keyPath: "id" });
  } else {
    categoriesStore = tx.objectStore(STORES.categories);
  }
  ensureIndex(categoriesStore, "by-type", "type");
  ensureIndex(categoriesStore, "by-name", "name");

  for (const name of [
    STORES.budgets,
    STORES.goals,
    STORES.people,
    STORES.debts,
    STORES.splits,
    STORES.settlements,
    STORES.recurringSchedules,
    STORES.friendSavings,
    STORES.settings
  ]) {
    if (!db.objectStoreNames.contains(name)) {
      db.createObjectStore(name, { keyPath: "id" });
    }
  }
}

function findMissingStores(db) {
  return Object.values(STORES).filter((name) => !db.objectStoreNames.contains(name));
}

function openWithVersion(targetVersion) {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support IndexedDB."));
      return;
    }

    const request = targetVersion !== undefined
      ? indexedDB.open(DB_NAME, targetVersion)
      : indexedDB.open(DB_NAME);

    request.onupgradeneeded = () => {
      ensureAllStoresAndIndexes(request.result, request.transaction);
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        databasePromise = undefined;
        cachedVersion = 0;
      };
      resolve(db);
    };

    request.onerror = () => {
      reject(request.error || new Error("IndexedDB could not be opened."));
    };

    request.onblocked = () => {
      reject(new Error("Database upgrade is blocked by another open Velora tab. Close other tabs and retry."));
    };
  });
}

export function openDatabase() {
  if (databasePromise && cachedVersion >= DB_VERSION) {
    return databasePromise;
  }

  // If Vite HMR changed DB_VERSION while an older handle was cached, reset cleanly
  if (databasePromise && cachedVersion < DB_VERSION) {
    databasePromise.then((oldDb) => oldDb?.close?.()).catch(() => {});
    databasePromise = undefined;
  }

  databasePromise = (async () => {
    try {
      // Opening without a hardcoded version always opens the browser's current version
      // (preventing VersionError when the browser has already self-healed to a higher version).
      let db = await openWithVersion();

      const missing = findMissingStores(db);
      if (missing.length > 0 || db.version < DB_VERSION) {
        const nextVersion = Math.max(db.version + 1, DB_VERSION);
        db.close();
        db = await openWithVersion(nextVersion);
      }

      cachedVersion = db.version;
      return db;
    } catch (error) {
      databasePromise = undefined;
      cachedVersion = 0;
      throw error;
    }
  })();

  return databasePromise;
}

export async function getAllRecords(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error(`Failed to read ${storeName}.`));
  });
}

export async function addRecord(storeName, record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).add(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error || new Error(`Failed to save to ${storeName}.`));
    tx.onabort = () => reject(tx.error || new Error("Save operation was cancelled."));
  });
}

export async function putRecord(storeName, record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error || new Error(`Failed to update ${storeName}.`));
    tx.onabort = () => reject(tx.error || new Error("Update operation was cancelled."));
  });
}

export async function deleteRecord(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve(id);
    tx.onerror = () => reject(tx.error || new Error(`Failed to delete from ${storeName}.`));
    tx.onabort = () => reject(tx.error || new Error("Delete operation was cancelled."));
  });
}

export async function addManyRecords(storeName, records) {
  if (!records.length) return [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    for (const record of records) {
      store.add(record);
    }
    tx.oncomplete = () => resolve(records);
    tx.onerror = () => reject(tx.error || new Error(`Failed to save records to ${storeName}.`));
    tx.onabort = () => reject(tx.error || new Error("Batch save was cancelled."));
  });
}

/**
 * Atomically checks that no transactions reference an account (as source or destination)
 * before deleting it, keeping the ledger balance-safe.
 */
export async function deleteAccountIfUnused(accountId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.accounts, STORES.transactions], "readwrite");
    const txStore = tx.objectStore(STORES.transactions);
    const accStore = tx.objectStore(STORES.accounts);
    let rejectionReason = null;

    const request = txStore.getAll();
    request.onsuccess = () => {
      const allTransactions = request.result || [];
      const linkedCount = allTransactions.filter(
        (item) => item.accountId === accountId || item.toAccountId === accountId
      ).length;

      if (linkedCount > 0) {
        rejectionReason = new Error(
          `This account is used by ${linkedCount} transaction${linkedCount === 1 ? "" : "s"}. Archive it instead, or delete/reassign those transactions first.`
        );
        tx.abort();
        return;
      }

      accStore.delete(accountId);
    };

    request.onerror = () => {
      rejectionReason = request.error || new Error("Could not verify linked transactions.");
      tx.abort();
    };

    tx.oncomplete = () => resolve(accountId);
    tx.onabort = () => reject(rejectionReason || tx.error || new Error("Account delete was cancelled."));
    tx.onerror = () => reject(rejectionReason || tx.error || new Error("Failed to delete account."));
  });
}

/**
 * Atomically deletes a category and unlinks it from any transactions using it
 * (marking them uncategorized without changing balances or amounts).
 */
export async function deleteCategoryAndUnlink(categoryId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.categories, STORES.transactions], "readwrite");
    const catStore = tx.objectStore(STORES.categories);
    const txStore = tx.objectStore(STORES.transactions);

    const request = txStore.getAll();
    request.onsuccess = () => {
      const allTransactions = request.result || [];
      const now = new Date().toISOString();
      for (const item of allTransactions) {
        if (item.categoryId === categoryId) {
          txStore.put({ ...item, categoryId: null, updatedAt: now });
        }
      }
      catStore.delete(categoryId);
    };

    tx.oncomplete = () => resolve(categoryId);
    tx.onabort = () => reject(tx.error || new Error("Category delete was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to delete category."));
  });
}

/**
 * Atomically saves a lending/borrowing debt record together with its linked
 * principal ledger transaction (if an account is selected).
 */
export async function addDebtWithLedger(debtRecord, ledgerTx = null) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.debts, STORES.transactions], "readwrite");
    tx.objectStore(STORES.debts).add(debtRecord);
    if (ledgerTx) {
      tx.objectStore(STORES.transactions).add(ledgerTx);
    }
    tx.oncomplete = () => resolve({ debtRecord, ledgerTx });
    tx.onabort = () => reject(tx.error || new Error("Debt save was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to save debt record."));
  });
}

/**
 * Atomically updates a debt record and optionally inserts, updates, or deletes
 * a linked transaction (used for repayments & editing principal amounts).
 */
export async function updateDebtWithLedger(debtRecord, { putTx = null, deleteTxId = null } = {}) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.debts, STORES.transactions], "readwrite");
    tx.objectStore(STORES.debts).put(debtRecord);
    if (putTx) {
      tx.objectStore(STORES.transactions).put(putTx);
    }
    if (deleteTxId) {
      tx.objectStore(STORES.transactions).delete(deleteTxId);
    }
    tx.oncomplete = () => resolve(debtRecord);
    tx.onabort = () => reject(tx.error || new Error("Debt update was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to update debt record."));
  });
}

/**
 * Atomically deletes a debt record and all of its linked ledger transactions
 * (principal + every repayment transaction) so no orphan cash entries remain.
 */
export async function deleteDebtWithLedger(debtRecord) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.debts, STORES.transactions], "readwrite");
    const txStore = tx.objectStore(STORES.transactions);

    if (debtRecord.ledgerTransactionId) {
      txStore.delete(debtRecord.ledgerTransactionId);
    }
    if (Array.isArray(debtRecord.repayments)) {
      for (const rep of debtRecord.repayments) {
        if (rep.transactionId) txStore.delete(rep.transactionId);
      }
    }
    tx.objectStore(STORES.debts).delete(debtRecord.id);

    tx.oncomplete = () => resolve(debtRecord.id);
    tx.onabort = () => reject(tx.error || new Error("Debt delete was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to delete debt record."));
  });
}

/**
 * Atomically saves a split expense together with its linked ledger transaction
 * (storing `userShare` so only the user's actual share counts as an expense).
 */
export async function addSplitWithLedger(splitRecord, ledgerTx = null) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.splits, STORES.transactions], "readwrite");
    tx.objectStore(STORES.splits).add(splitRecord);
    if (ledgerTx) {
      tx.objectStore(STORES.transactions).add(ledgerTx);
    }
    tx.oncomplete = () => resolve({ splitRecord, ledgerTx });
    tx.onabort = () => reject(tx.error || new Error("Split expense save was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to save split expense."));
  });
}

export async function deleteSplitWithLedger(splitRecord) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.splits, STORES.transactions], "readwrite");
    tx.objectStore(STORES.splits).delete(splitRecord.id);
    if (splitRecord.ledgerTransactionId) {
      tx.objectStore(STORES.transactions).delete(splitRecord.ledgerTransactionId);
    }
    tx.oncomplete = () => resolve(splitRecord.id);
    tx.onabort = () => reject(tx.error || new Error("Split delete was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to delete split expense."));
  });
}

export async function addSettlementWithLedger(settlementRecord, ledgerTx = null) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.settlements, STORES.transactions], "readwrite");
    tx.objectStore(STORES.settlements).add(settlementRecord);
    if (ledgerTx) {
      tx.objectStore(STORES.transactions).add(ledgerTx);
    }
    tx.oncomplete = () => resolve({ settlementRecord, ledgerTx });
    tx.onabort = () => reject(tx.error || new Error("Settlement save was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to save settlement."));
  });
}

export async function deleteSettlementWithLedger(settlementRecord) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.settlements, STORES.transactions], "readwrite");
    tx.objectStore(STORES.settlements).delete(settlementRecord.id);
    if (settlementRecord.ledgerTransactionId) {
      tx.objectStore(STORES.transactions).delete(settlementRecord.ledgerTransactionId);
    }
    tx.oncomplete = () => resolve(settlementRecord.id);
    tx.onabort = () => reject(tx.error || new Error("Settlement delete was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to delete settlement."));
  });
}

/**
 * Atomically posts a recurring schedule occurrence as a real ledger transaction
 * and records `dateISO` in `schedule.postedDates` to guarantee zero duplicates.
 */
export async function postRecurringOccurrenceWithLedger(updatedSchedule, ledgerTx) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.recurringSchedules, STORES.transactions], "readwrite");
    tx.objectStore(STORES.recurringSchedules).put(updatedSchedule);
    tx.objectStore(STORES.transactions).add(ledgerTx);
    tx.oncomplete = () => resolve({ updatedSchedule, ledgerTx });
    tx.onabort = () => reject(tx.error || new Error("Recurring entry posting was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to post recurring entry."));
  });
}

/**
 * Atomically clears all financial object stores (used by confirmed Reset & Replace restore).
 */
export async function clearAllStores() {
  const db = await openDatabase();
  const names = Object.values(STORES);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readwrite");
    for (const name of names) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("Clear data was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to clear local database."));
  });
}

/**
 * Atomically imports a validated backup payload using either `merge` (skips duplicate IDs)
 * or `replace` (clears stores first, then writes backup records).
 */
export async function importBackupAtomic(dataByStore, mode = "merge") {
  const db = await openDatabase();
  const names = Object.values(STORES);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, "readwrite");

    if (mode === "replace") {
      for (const name of names) {
        tx.objectStore(name).clear();
      }
    }

    for (const name of names) {
      const records = Array.isArray(dataByStore[name]) ? dataByStore[name] : [];
      const store = tx.objectStore(name);
      for (const record of records) {
        if (record && typeof record === "object" && record.id) {
          store.put(record);
        }
      }
    }

    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("Backup import was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to import backup."));
  });
}

/**
 * Atomically saves a friend's custodial saving record with an optional
 * `custodial-deposit` ledger transaction.
 */
export async function addFriendSavingWithLedger(record, ledgerTx = null) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.friendSavings, STORES.transactions], "readwrite");
    tx.objectStore(STORES.friendSavings).add(record);
    if (ledgerTx) {
      tx.objectStore(STORES.transactions).add(ledgerTx);
    }
    tx.oncomplete = () => resolve({ record, ledgerTx });
    tx.onabort = () => reject(tx.error || new Error("Friend saving save was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to save friend saving."));
  });
}

export async function updateFriendSavingWithLedger(record, { putTx = null, deleteTxId = null } = {}) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.friendSavings, STORES.transactions], "readwrite");
    tx.objectStore(STORES.friendSavings).put(record);
    if (putTx) {
      tx.objectStore(STORES.transactions).put(putTx);
    }
    if (deleteTxId) {
      tx.objectStore(STORES.transactions).delete(deleteTxId);
    }
    tx.oncomplete = () => resolve(record);
    tx.onabort = () => reject(tx.error || new Error("Friend saving update was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to update friend saving."));
  });
}

export async function deleteFriendSavingWithLedger(record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.friendSavings, STORES.transactions], "readwrite");
    const txStore = tx.objectStore(STORES.transactions);
    if (Array.isArray(record.entries)) {
      for (const entry of record.entries) {
        if (entry.ledgerTransactionId) {
          txStore.delete(entry.ledgerTransactionId);
        }
      }
    }
    tx.objectStore(STORES.friendSavings).delete(record.id);
    tx.oncomplete = () => resolve(record.id);
    tx.onabort = () => reject(tx.error || new Error("Friend saving delete was cancelled."));
    tx.onerror = () => reject(tx.error || new Error("Failed to delete friend saving."));
  });
}
