import { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { exportBalanceSheetPDF } from '../../utils/pdfExportUtils';
import { calculateLabourSummary, calculatePartnerSummary } from '../../utils/partnerLabourUtils';
import logoImg from '../../assets/logo.jpeg';
import {
  Scale,
  Calendar,
  Download,
  TrendingUp,
  Wallet,
  CreditCard,
  RefreshCw,
  Banknote
} from 'lucide-react';
import { formatMoney } from '../../utils/format';
import { useCollections } from '../../hooks/useCollections';

const TONES = {
  indigo: { text: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-neutral-900', line: 'border-indigo-500' },
  rose: { text: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-neutral-900', line: 'border-rose-500' },
  emerald: { text: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-neutral-900', line: 'border-emerald-500' },
  slate: { text: 'text-slate-900 dark:text-white', bg: 'bg-slate-50 dark:bg-neutral-900', line: 'border-slate-400' },
};

const SummaryCard = ({ label, value, hint, icon: Icon, tone }) => (
  <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 min-w-0">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-slate-500 dark:text-neutral-400 truncate">{label}</span>
      <span className={`p-1.5 rounded-lg shrink-0 ${TONES[tone].bg} ${TONES[tone].text}`}>
        <Icon className="w-3.5 h-3.5" />
      </span>
    </div>
    <p className={`text-base sm:text-xl font-semibold mt-1 truncate ${tone === 'rose' ? TONES.rose.text : 'text-slate-900 dark:text-white'}`}>{value}</p>
    <p className="text-[11px] text-slate-400 dark:text-neutral-500 truncate">{hint}</p>
  </div>
);

const SectionTitle = ({ icon: Icon, title, total, tone }) => (
  <div className={`flex items-center justify-between gap-3 border-b-2 pb-2 ${TONES[tone].line}`}>
    <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
      <Icon className={`w-[18px] h-[18px] shrink-0 ${TONES[tone].text}`} />
      <span className="truncate">{title}</span>
    </h3>
    <span className={`text-sm font-semibold shrink-0 ${TONES[tone].text}`}>{total}</span>
  </div>
);

// tone: 'rose' always red, 'auto' green/red by sign; default neutral (red only when warnNegative and below zero).
const Row = ({ label, hint, value, fmt, tone, hideIfZero = false, warnNegative = false }) => {
  const num = Number(value || 0);
  if (hideIfZero && Math.abs(num) < 0.005) return null;
  let color = 'text-slate-900 dark:text-white';
  if (tone === 'rose') color = TONES.rose.text;
  else if (tone === 'auto') color = num >= 0 ? TONES.emerald.text : TONES.rose.text;
  else if (warnNegative && num < 0) color = TONES.rose.text;
  return (
    <div className="px-4 py-2.5 flex justify-between items-center gap-3">
      <div className="min-w-0">
        <span className="text-slate-700 dark:text-neutral-300 block">{label}</span>
        {hint && <span className="text-[11px] text-slate-400 dark:text-neutral-500 block">{hint}</span>}
      </div>
      <span className={`font-semibold shrink-0 ${color}`}>{fmt(num)}</span>
    </div>
  );
};

const TotalBar = ({ label, value, tone }) => (
  <div className="px-4 py-3 rounded-xl bg-slate-50 dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 flex justify-between items-center gap-3">
    <span className="text-sm font-semibold text-slate-800 dark:text-neutral-200">{label}</span>
    <span className={`text-base font-semibold ${TONES[tone].text}`}>{value}</span>
  </div>
);

// Ledger entries that record stock movement or credit, not money changing hands.
const NON_MONEY_TYPES = new Set(['recipe consumption', 'recipe restock']);
const NON_MONEY_METHODS = new Set(['raw inventory', 'inventory restock', 'credit']);

export const BalanceSheetReport = () => {
  const { data, refreshData } = useApp();

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [asOfDate, setAsOfDate] = useState(todayStr);

  const currency = data?.settings?.currencySymbol || '₹';
  const fmt = (val) => formatMoney(val, currency, 'en-IN');

  const { sales, purchases, expenses, transactions, products, rawMaterials, customers, suppliers } = useCollections();

  const balanceSheet = useMemo(() => {
    // Filter items up to asOfDate
    const isUpToDate = (dateStr) => {
      if (!dateStr) return true;
      const itemDate = String(dateStr).slice(0, 10);
      return itemDate <= asOfDate;
    };

    // 1. ASSETS CALCULATION (100% Real Database Records)
    const filteredTxns = transactions.filter(t => isUpToDate(t.date));

    // Cash and bank from money that actually moved. Skipped: ingredient
    // usage/restock entries (stock, not money) and credit sales (counted
    // under "customers to collect from" until they pay).
    let cashInHand = 0;
    let bankBalances = 0;

    filteredTxns.forEach(t => {
      const method = String(t.paymentMethod || 'Cash').toLowerCase();
      const type = String(t.type || '').toLowerCase();
      if (NON_MONEY_TYPES.has(type) || NON_MONEY_METHODS.has(method)) return;
      const amt = Number(t.amount || 0);
      const isCash = method === 'cash';
      if (t.flow === 'IN') {
        if (isCash) cashInHand += amt;
        else bankBalances += amt;
      } else if (t.flow === 'OUT') {
        if (isCash) cashInHand -= amt;
        else bankBalances -= amt;
      }
    });

    const totalCash = cashInHand + bankBalances;

    // Accounts Receivable (Real Customer Credit Dues)
    const accountsReceivable = customers.reduce((sum, c) => sum + Math.max(0, Number(c.outstandingBalance || 0)), 0);

    // Inventory on Hand (Real Stock * Cost Price)
    const productsInventory = products.reduce((sum, p) => {
      const stock = Math.max(0, Number(p.currentStock || 0));
      const cost = Number(p.costPrice || p.price || 0);
      return sum + (stock * cost);
    }, 0);

    const rawMaterialsInventory = rawMaterials.reduce((sum, rm) => {
      const stock = Math.max(0, Number(rm.currentStock || 0));
      const cost = Number(rm.costPrice || 0);
      return sum + (stock * cost);
    }, 0);

    const totalInventory = productsInventory + rawMaterialsInventory;

    // Real Total Assets
    const totalAssets = totalCash + accountsReceivable + totalInventory;

    // 2. LIABILITIES CALCULATION (100% Real Records)
    // Accounts Payable (Real Outstanding Supplier Dues)
    const accountsPayable = suppliers.reduce((sum, s) => sum + Math.max(0, Number(s.outstandingBalance || 0)), 0);

    // Tax Payable (Real GST Output Collected from Sales)
    const filteredSales = sales.filter(s => isUpToDate(s.date));
    const taxPayable = filteredSales.reduce((sum, s) => sum + Number(s.taxAmount || 0), 0);

    // Labour Salaries Payable (Accrued wages unpaid up to date)
    const labourSummary = calculateLabourSummary({
      labourers: data?.labourers || [],
      salaryPayments: data?.salaryPayments || [],
      attendance: data?.attendance || [],
      filterStartDate: '',
      filterEndDate: asOfDate
    });
    const salariesPayable = Math.max(0, Number(labourSummary.totalPending || 0));

    // Real Total Liabilities
    const totalLiabilities = accountsPayable + taxPayable + salariesPayable;

    // 3. EQUITY CALCULATION (Real Business Net Worth & Cumulative Profits)
    // Retained Earnings = Cumulative Net Income up to date (Revenue - COGS - Expenses)
    const totalRevenue = filteredSales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
    const filteredPurchases = purchases.filter(p => isUpToDate(p.date));
    const totalPurchasesCost = filteredPurchases.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
    const filteredExpenses = expenses.filter(e => isUpToDate(e.date));
    const totalExpCost = filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const retainedEarnings = totalRevenue - totalPurchasesCost - totalExpCost;

    // Partner Equity Breakdown
    const partnerSummary = calculatePartnerSummary({
      partners: data?.partners || [],
      withdrawals: data?.partnerWithdrawals || [],
      sales,
      purchases,
      expenses,
      salaryPayments: data?.salaryPayments || [],
      filterStartDate: '',
      filterEndDate: asOfDate
    });

    // Owners' share = everything the kitchen has minus everything it owes.
    // Split into: profit so far, money partners took out, and the rest
    // (money owners put in, opening balances, stock still unsold, etc.).
    const partnerWithdrawalsTotal = (data?.partnerWithdrawals || [])
      .filter(w => isUpToDate(w.date))
      .reduce((sum, w) => sum + Number(w.amount || 0), 0);
    const totalEquity = totalAssets - totalLiabilities;
    const initialCapital = totalEquity - retainedEarnings + partnerWithdrawalsTotal;
    const totalLiabAndEquity = totalLiabilities + totalEquity;

    return {
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabAndEquity,
      assets: {
        cashInHand: Math.max(0, cashInHand),
        bankBalances: Math.max(0, bankBalances),
        totalCash,
        accountsReceivable,
        productsInventory,
        rawMaterialsInventory,
        totalInventory,
        totalCurrentAssets: totalAssets
      },
      liabilities: {
        accountsPayable,
        taxPayable,
        salariesPayable,
        totalCurrentLiabilities: totalLiabilities,
        totalLiabilities
      },
      equity: {
        initialCapital,
        retainedEarnings,
        partnerWithdrawals: partnerWithdrawalsTotal,
        totalEquity,
        partnersEquity: (partnerSummary.partners || []).map(p => ({
          name: p.name,
          percentage: p.percentage,
          allocatedProfit: p.allocatedProfit,
          withdrawals: p.totalWithdrawals,
          balance: p.remainingBalance
        }))
      }
    };
  }, [transactions, sales, purchases, expenses, products, rawMaterials, customers, suppliers, data?.labourers, data?.salaryPayments, data?.attendance, data?.partners, data?.partnerWithdrawals, asOfDate]);

  // Export to PDF with embedded logo
  const handleExportPDF = async () => {
    let logoDataUrl = data?.settings?.logo || '';
    if (!logoDataUrl.startsWith('data:image')) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise((resolve) => {
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || 120;
            canvas.height = img.naturalHeight || 120;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            logoDataUrl = canvas.toDataURL('image/jpeg', 0.9);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = data?.settings?.logo || logoImg;
        });
      } catch (err) {
        console.warn('Could not encode logo for PDF:', err);
      }
    }

    exportBalanceSheetPDF({
      balanceSheetData: balanceSheet,
      asOfDate,
      settings: {
        ...(data?.settings || {}),
        logo: logoDataUrl || data?.settings?.logo
      },
      currency
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Brand Header with Kitchen Logo */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={data?.settings?.logo || logoImg}
            alt="Brand Logo"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover ring-2 ring-indigo-500/30 shadow-md shadow-indigo-500/15 shrink-0 bg-slate-900"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              {data?.settings?.companyName || 'Boxy Cloud Kitchen'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Balance sheet · what the kitchen has, what it owes, and what's left for the owners
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="primary"
            size="sm"
            onClick={handleExportPDF}
            icon={Download}
            className="text-xs bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-600/20"
          >
            Export to PDF
          </Button>
        </div>
      </div>

      {/* Control Bar: Date Selector & Presets */}
      <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* As of Date Selector */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="flex-1 sm:flex-initial">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">As of Date</span>
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="w-full sm:w-auto px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {/* Quick Date Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            <button
              onClick={() => setAsOfDate(todayStr)}
              className={`whitespace-nowrap px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
                asOfDate === todayStr
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => {
                const now = new Date();
                const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
                setAsOfDate(lastMonthEnd);
              }}
              className="whitespace-nowrap px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900"
            >
              Last Month End
            </button>
            <button
              onClick={() => {
                const now = new Date();
                const startOfYear = `${now.getFullYear()}-01-01`;
                setAsOfDate(startOfYear);
              }}
              className="whitespace-nowrap px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900"
            >
              Start of Year
            </button>

            <Button
              variant="outline"
              size="sm"
              onClick={refreshData}
              icon={RefreshCw}
              className="text-xs h-7 ml-1"
              title="Refresh Real Data"
            >
              Sync
            </Button>
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <SummaryCard label="Kitchen has" value={fmt(balanceSheet.totalAssets)} hint="Money, dues & stock" icon={Wallet} tone="indigo" />
        <SummaryCard label="Kitchen owes" value={fmt(balanceSheet.totalLiabilities)} hint="Suppliers, wages & GST" icon={CreditCard} tone="rose" />
        <SummaryCard
          label="Owners' share"
          value={fmt(balanceSheet.totalEquity)}
          hint="Has minus owes"
          icon={TrendingUp}
          tone={balanceSheet.totalEquity >= 0 ? 'emerald' : 'rose'}
        />
        <SummaryCard
          label="Money available"
          value={fmt(balanceSheet.assets.totalCash)}
          hint="Cash drawer + bank/UPI"
          icon={Banknote}
          tone={balanceSheet.assets.totalCash >= 0 ? 'indigo' : 'rose'}
        />
      </div>

      {balanceSheet.assets.totalCash < 0 && (
        <p className="text-xs px-3 py-2 rounded-xl bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          More money has gone out than came in on record. Add the cash and bank money the kitchen started with (or any money owners put in) so this shows the real amount.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* WHAT THE KITCHEN HAS */}
        <div className="space-y-3">
          <SectionTitle icon={Wallet} title="What the kitchen has" total={fmt(balanceSheet.totalAssets)} tone="indigo" />
          <Card noPadding>
            <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-sm">
              <Row label="Cash in the drawer" value={balanceSheet.assets.cashInHand} fmt={fmt} warnNegative />
              <Row label="Bank & UPI / card" value={balanceSheet.assets.bankBalances} fmt={fmt} warnNegative />
              <Row
                label="Customers to collect from"
                hint="Credit orders not paid yet"
                value={balanceSheet.assets.accountsReceivable}
                fmt={fmt}
                hideIfZero
              />
              <Row
                label="Ingredients in stock"
                hint="Raw materials at purchase cost"
                value={balanceSheet.assets.rawMaterialsInventory}
                fmt={fmt}
              />
              <Row
                label="Ready items in stock"
                hint="Drinks, packed items, etc."
                value={balanceSheet.assets.productsInventory}
                fmt={fmt}
                hideIfZero
              />
            </div>
          </Card>
          <TotalBar label="Total the kitchen has" value={fmt(balanceSheet.totalAssets)} tone="indigo" />
        </div>

        {/* WHAT IT OWES + OWNERS' SHARE */}
        <div className="space-y-3">
          <SectionTitle icon={CreditCard} title="What the kitchen owes" total={fmt(balanceSheet.totalLiabilities)} tone="rose" />
          <Card noPadding>
            <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-sm">
              <Row
                label="Suppliers to pay"
                hint={`Unpaid ingredient bills · ${suppliers.length} supplier${suppliers.length === 1 ? '' : 's'}`}
                value={balanceSheet.liabilities.accountsPayable}
                fmt={fmt}
                tone="rose"
              />
              <Row
                label="Staff wages due"
                hint="Earned by staff, not paid yet"
                value={balanceSheet.liabilities.salariesPayable}
                fmt={fmt}
                tone="rose"
              />
              <Row
                label="GST to pay"
                hint="GST collected on bills, owed to the government"
                value={balanceSheet.liabilities.taxPayable}
                fmt={fmt}
                tone="rose"
                hideIfZero
              />
              {balanceSheet.totalLiabilities === 0 && (
                <p className="px-4 py-3 text-xs text-emerald-600 dark:text-emerald-400">Nothing owed right now.</p>
              )}
            </div>
          </Card>

          <SectionTitle icon={Scale} title="Owners' share" total={fmt(balanceSheet.totalEquity)} tone="emerald" />
          <Card noPadding>
            <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-sm">
              <Row
                label="Profit so far"
                hint="Sales − purchases − expenses & salaries"
                value={balanceSheet.equity.retainedEarnings}
                fmt={fmt}
                tone="auto"
              />
              <Row
                label="Taken out by partners"
                hint="Partner withdrawals"
                value={-balanceSheet.equity.partnerWithdrawals}
                fmt={fmt}
                tone="auto"
                hideIfZero
              />
              <Row
                label="Owners' money & other"
                hint="Money put in, opening balances, unsold stock"
                value={balanceSheet.equity.initialCapital}
                fmt={fmt}
                hideIfZero
              />
            </div>

            {balanceSheet.equity.partnersEquity?.length > 0 && (
              <div className="border-t border-slate-100 dark:border-neutral-800 px-4 py-3 space-y-2">
                <span className="text-[11px] font-medium text-slate-400 block">Each partner's share of profit (after withdrawals)</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {balanceSheet.equity.partnersEquity.map((p, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-900 text-xs min-w-0">
                      <div className="flex items-center justify-between gap-1 text-slate-600 dark:text-neutral-300">
                        <span className="truncate">{p.name}</span>
                        <span className="text-indigo-600 dark:text-indigo-400 shrink-0">{p.percentage}%</span>
                      </div>
                      <div className={`text-sm font-semibold mt-1 ${Number(p.balance) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {fmt(p.balance)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
          <TotalBar label="Owes + owners' share" value={fmt(balanceSheet.totalLiabAndEquity)} tone="slate" />
        </div>
      </div>
    </div>
  );
};
