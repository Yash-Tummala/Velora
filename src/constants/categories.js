export const ACCOUNT_TYPES = [
  { value: "savings", label: "Savings" },
  { value: "salary", label: "Salary" },
  { value: "current", label: "Current" },
  { value: "credit-card", label: "Credit card" },
  { value: "cash", label: "Cash wallet" },
  { value: "other", label: "Other" }
];

export const CATEGORY_COLORS = [
  "#9b82ff",
  "#54d5e8",
  "#4bd6a0",
  "#f5ad72",
  "#ff7e95",
  "#6ea8ff",
  "#ffd166",
  "#b48ead",
  "#2ec4b6",
  "#94a3b8"
];

export const CATEGORY_ICON_KEYS = [
  "tag",
  "utensils",
  "shopping-cart",
  "car",
  "fuel",
  "shopping-bag",
  "home",
  "zap",
  "graduation-cap",
  "heart-pulse",
  "film",
  "plane",
  "repeat",
  "sparkles",
  "briefcase",
  "laptop",
  "gift",
  "percent",
  "wallet"
];

export const STARTER_CATEGORIES = [
  // Expense categories (Master Specification Section 9)
  { name: "Food", type: "expense", color: "#f5ad72", icon: "utensils", subcategories: ["Dining out", "Coffee", "Takeout"] },
  { name: "Groceries", type: "expense", color: "#4bd6a0", icon: "shopping-cart", subcategories: ["Vegetables", "Dairy", "Staples"] },
  { name: "Transport", type: "expense", color: "#54d5e8", icon: "car", subcategories: ["Cab", "Metro", "Bus"] },
  { name: "Fuel", type: "expense", color: "#6ea8ff", icon: "fuel", subcategories: [] },
  { name: "Shopping", type: "expense", color: "#ff7e95", icon: "shopping-bag", subcategories: ["Clothing", "Electronics"] },
  { name: "Rent", type: "expense", color: "#9b82ff", icon: "home", subcategories: [] },
  { name: "Utilities", type: "expense", color: "#6ea8ff", icon: "zap", subcategories: ["Electricity", "Internet", "Mobile", "Water"] },
  { name: "Education", type: "expense", color: "#b48ead", icon: "graduation-cap", subcategories: ["Courses", "Books"] },
  { name: "Healthcare", type: "expense", color: "#2ec4b6", icon: "heart-pulse", subcategories: ["Pharmacy", "Doctor"] },
  { name: "Entertainment", type: "expense", color: "#b48ead", icon: "film", subcategories: ["Movies", "Events"] },
  { name: "Travel", type: "expense", color: "#54d5e8", icon: "plane", subcategories: ["Flights", "Hotels"] },
  { name: "Subscriptions", type: "expense", color: "#ffd166", icon: "repeat", subcategories: ["Streaming", "Software"] },
  { name: "Personal care", type: "expense", color: "#ff7e95", icon: "sparkles", subcategories: [] },
  { name: "Other expenses", type: "expense", color: "#94a3b8", icon: "tag", subcategories: [] },

  // Income categories (Master Specification Section 9)
  { name: "Salary", type: "income", color: "#4bd6a0", icon: "briefcase", subcategories: [] },
  { name: "Freelance", type: "income", color: "#54d5e8", icon: "laptop", subcategories: [] },
  { name: "Business", type: "income", color: "#9b82ff", icon: "wallet", subcategories: [] },
  { name: "Interest", type: "income", color: "#ffd166", icon: "percent", subcategories: ["Savings interest", "FD"] },
  { name: "Cashback", type: "income", color: "#2ec4b6", icon: "sparkles", subcategories: [] },
  { name: "Gift", type: "income", color: "#f5ad72", icon: "gift", subcategories: [] },
  { name: "Other income", type: "income", color: "#94a3b8", icon: "tag", subcategories: [] }
];
