export const initialState = {
  accounts: [],
  transactions: [],
  categories: [],
  budgets: [],
  goals: [],
  debts: [],
  splits: [],
  settlements: [],
  recurringSchedules: [],
  friendSavings: []
};

export function appReducer(state, action) {
  switch (action.type) {
    case "DATA_LOADED":
      return {
        ...state,
        accounts: action.payload.accounts,
        transactions: action.payload.transactions,
        categories: action.payload.categories,
        budgets: action.payload.budgets || [],
        goals: action.payload.goals || [],
        debts: action.payload.debts || [],
        splits: action.payload.splits || [],
        settlements: action.payload.settlements || [],
        recurringSchedules: action.payload.recurringSchedules || [],
        friendSavings: action.payload.friendSavings || []
      };
    case "ACCOUNTS_LOADED":
      return { ...state, accounts: action.payload };
    case "TRANSACTIONS_LOADED":
      return { ...state, transactions: action.payload };
    case "CATEGORIES_LOADED":
      return { ...state, categories: action.payload };
    case "BUDGETS_LOADED":
      return { ...state, budgets: action.payload };
    case "GOALS_LOADED":
      return { ...state, goals: action.payload };
    case "DEBTS_LOADED":
      return { ...state, debts: action.payload };
    case "SPLITS_LOADED":
      return { ...state, splits: action.payload };
    case "SETTLEMENTS_LOADED":
      return { ...state, settlements: action.payload };
    case "RECURRING_LOADED":
      return { ...state, recurringSchedules: action.payload };
    case "FRIEND_SAVINGS_LOADED":
      return { ...state, friendSavings: action.payload };
    default:
      return state;
  }
}
