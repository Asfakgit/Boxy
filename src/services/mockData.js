/**
 * Ashvo POS — Core Initial State
 * Configured for India (₹ / INR)
 */

export const INITIAL_DATA = {
  settings: {
    companyName: "Ashvo POS",
    tagline: "",
    currencySymbol: "₹",
    taxRate: 0,
    invoiceFooter: "Thank you for your order!",
    whatsappTemplate: "Hello {customerName}, your invoice #{invoiceNumber} for {currency}{amount} is ready. Thank you for your order!"
  },
  transactions: [],
  sales: [],
  products: [],
  rawMaterials: [],
  purchases: [],
  expenses: [],
  customers: [],
  suppliers: [],
  recipes: [],
  partners: [],
  labourers: [],
  partnerWithdrawals: [],
  salaryPayments: [],
  attendance: []
};

/**
 * Boxy Cloud Kitchen's data lives in the main Google Sheet (the app was first
 * built for them). Its bills keep these details unless changed in Settings.
 */
export const MAIN_SHEET_SETTINGS = {
  companyName: "Boxy Cloud Kitchen",
  tagline: "Speedy & Professional Cloud Kitchen POS",
  logo: "/boxy-logo.jpg",
  invoiceFooter: "Thank you for choosing Boxy Cloud Kitchen! Freshness & quality guaranteed."
};
