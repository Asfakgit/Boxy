import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Table } from '../components/ui/Table';
import {
  Printer,
  Share2,
  Receipt,
  User,
  Download,
  Eye,
  ExternalLink,
  RotateCcw,
  Lock,
  Trash2
} from 'lucide-react';
import { useAdminLock } from '../context/AdminLockContext';
import { printOrderReceipt } from '../utils/receiptPrinter';
import { shareBillAsPNGViaWhatsApp, downloadBillPNG } from '../utils/billImageUtils';
import { WhatsAppShareDialog } from '../components/bill/WhatsAppShareDialog';
import { exportOrdersPDF } from '../utils/pdfExportUtils';
import { DEFAULT_SHEET_URL } from '../services/apiService';
import { formatMoney } from '../utils/format';
import { useCollections } from '../hooks/useCollections';

export const OrdersHistory = () => {
  const { data, showToast, refundAndRestockOrder, showConfirmDialog, deleteItem } = useApp();
  const { isUnlocked: adminUnlocked, requestUnlock } = useAdminLock();

  // Cancelling an order gives money back and changes stock, so only an admin can do it.
  const askCancelOrder = (order, afterCancel) => {
    requestUnlock(() => {
      showConfirmDialog({
        title: 'Cancel Order & Restock',
        itemName: `#${order.invoiceNumber}`,
        message: `Cancel order #${order.invoiceNumber}? Its ingredients go back into stock and ₹${Number(order.totalAmount || 0).toFixed(2)} is recorded as refunded (or removed from the customer's due for credit orders).`,
        type: 'danger',
        confirmText: 'Yes, Cancel & Restock',
        onConfirm: async () => {
          await refundAndRestockOrder(order.invoiceNumber);
          afterCancel?.();
        }
      });
    });
  };
  const cancelTitle = adminUnlocked ? 'Cancel order & restock' : 'Cancel order (admin password needed)';

  // Only cancelled orders can be removed: cancelling has already put the stock
  // back and reversed the money, so removing the row leaves the books correct.
  // The "Sale Cancelled" entry stays in Cash Flow as the record of what happened.
  const askDeleteOrder = (order, afterDelete) => {
    requestUnlock(() => {
      showConfirmDialog({
        title: 'Remove Order',
        itemName: `#${order.invoiceNumber}`,
        message: `Remove cancelled order #${order.invoiceNumber} from the list and the Google Sheet? This can't be undone.`,
        type: 'delete',
        confirmText: 'Yes, Remove',
        onConfirm: async () => {
          await deleteItem('Sales', order.invoiceNumber, `Order #${order.invoiceNumber}`);
          afterDelete?.();
        }
      });
    });
  };
  const deleteTitle = adminUnlocked ? 'Remove order' : 'Remove order (admin password needed)';
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [filterPayment, setFilterPayment] = useState('ALL');
  const [isSharingPNG, setIsSharingPNG] = useState(false);
  const [desktopShare, setDesktopShare] = useState(null);
  const [isDownloadingPNG, setIsDownloadingPNG] = useState(false);

  const currency = data?.settings?.currencySymbol || '₹';
  const fmt = (val) => formatMoney(val, currency);

  const { sales } = useCollections();
  const filteredSales = filterPayment === 'ALL' ? sales : sales.filter(s => s.paymentMethod === filterPayment);

  // Cancelled orders stay in the list but don't count as sales.
  const activeSales = sales.filter(s => s.status !== 'Cancelled');
  const totalSalesRevenue = activeSales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
  const totalGrossProfit = activeSales.reduce((sum, s) => sum + Number(s.grossProfit || 0), 0);
  const avgOrderValue = activeSales.length > 0 ? totalSalesRevenue / activeSales.length : 0;

  const handleOpenReceipt = (order) => {
    setSelectedOrder(order);
    setReceiptModalOpen(true);
  };

  const handleSharePNG = async (order) => {
    const targetOrder = order || selectedOrder;
    if (!targetOrder) return;
    setIsSharingPNG(true);
    try {
      const res = await shareBillAsPNGViaWhatsApp(targetOrder, data?.settings, { customers: data?.customers });
      if (res?.needsDesktopStep) {
        setDesktopShare(res);
      } else if (res?.message) {
        showToast(res.message, res.success ? 'success' : 'info');
      }
    } catch (err) {
      showToast('Error sharing bill image: ' + err.message, 'error');
    } finally {
      setIsSharingPNG(false);
    }
  };

  const handleDownloadPNG = async (order) => {
    const targetOrder = order || selectedOrder;
    if (!targetOrder) return;
    setIsDownloadingPNG(true);
    try {
      const filename = await downloadBillPNG(targetOrder, data?.settings, 'printable-receipt-history');
      showToast(`Bill image saved as ${filename}!`, 'success');
    } catch (err) {
      showToast('Error downloading image: ' + err.message, 'error');
    } finally {
      setIsDownloadingPNG(false);
    }
  };

  // 1. Export Clean PDF of Invoices
  const handleExportPDF = () => {
    exportOrdersPDF({
      sales: filteredSales,
      filterPayment,
      settings: data?.settings || {},
      currency
    });
    showToast('Orders report downloaded in PDF format!', 'success');
  };

  const columns = [
    {
      header: 'Invoice #',
      accessor: 'invoiceNumber',
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs">
            <Receipt className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm text-indigo-600 dark:text-indigo-400">{r.invoiceNumber}</span>
        </div>
      )
    },
    {
      header: 'Date & Time',
      accessor: 'date',
      render: (r) => (
        <div className="text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-200 block">
            {r.date ? new Date(r.date).toLocaleDateString('en-GB') : '—'}
          </span>
          <span className="text-slate-400 text-[11px]">
            {r.date ? new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
          </span>
        </div>
      )
    },
    {
      header: 'Customer',
      accessor: 'customerName',
      render: (r) => (
        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
          <User className="w-3.5 h-3.5 text-slate-400" />
          <span>{r.customerName || 'Walk-in Customer'}</span>
        </div>
      )
    },
    {
      header: 'Items Ordered',
      accessor: 'itemsSummary',
      render: (r) => (
        <span className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate max-w-xs block" title={r.itemsSummary}>
          {r.itemsSummary || (r.items && r.items.length > 0 ? r.items.map(i => `${i.quantity}x ${i.productName || i.name}`).join(', ') : 'POS Sale')}
        </span>
      )
    },
    {
      header: 'Gross Profit',
      accessor: 'grossProfit',
      render: (r) => <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">{fmt(r.grossProfit)}</span>
    },
    {
      header: 'Total Paid',
      accessor: 'totalAmount',
      render: (r) => <span className="font-bold text-sm text-slate-900 dark:text-white">{fmt(r.totalAmount)}</span>
    },
    {
      header: 'Method',
      accessor: 'paymentMethod',
      render: (r) => <Badge variant={r.paymentMethod === 'Credit' ? 'warning' : 'default'}>{r.paymentMethod || 'Cash'}</Badge>
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (r) => (
        <Badge variant={r.status === 'Cancelled' ? 'danger' : 'success'}>
          {r.status || 'Completed'}
        </Badge>
      )
    },
    {
      header: 'Actions',
      accessor: 'actions',
      render: (r) => (
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleOpenReceipt(r)}
            className="text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 p-1.5"
            title="View & Print Receipt"
          >
            <Eye className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => printOrderReceipt(r, data?.settings)}
            className="text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 p-1.5"
            title="Print Thermal / PDF Receipt"
          >
            <Printer className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleSharePNG(r)}
            className="text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 p-1.5"
            title="Share Bill as PNG via WhatsApp"
          >
            <Share2 className="w-4 h-4" />
          </Button>
          {r.status !== 'Cancelled' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => askCancelOrder(r)}
              className="relative text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1.5"
              title={cancelTitle}
              aria-label={cancelTitle}
            >
              <RotateCcw className="w-4 h-4" />
              {!adminUnlocked && (
                <Lock className="absolute -right-0.5 -bottom-0.5 w-2.5 h-2.5 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
              )}
            </Button>
          )}
          {r.status === 'Cancelled' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => askDeleteOrder(r)}
              className="relative text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1.5"
              title={deleteTitle}
              aria-label={deleteTitle}
            >
              <Trash2 className="w-4 h-4" />
              {!adminUnlocked && (
                <Lock className="absolute -right-0.5 -bottom-0.5 w-2.5 h-2.5 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
              )}
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header with Cloud Sync, Open Sheet, and Export PDF */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">Orders & Invoices History</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete audit log of all completed POS checkouts, stored directly in Google Sheets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Direct Link to Google Sheet Database */}
          <a
            href={DEFAULT_SHEET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
            <span>Google Sheet</span>
          </a>

          {/* Export to PDF */}
          <Button
            onClick={handleExportPDF}
            variant="primary"
            icon={Download}
            size="sm"
            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm text-xs"
          >
            Export to PDF
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] sm:text-xs font-bold uppercase text-slate-400">Total Invoiced</p>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">{sales.length} Orders</h3>
        </div>
        <div className="p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] sm:text-xs font-bold uppercase text-slate-400">Sales Volume</p>
          <h3 className="text-xl sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{fmt(totalSalesRevenue)}</h3>
        </div>
        <div className="p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] sm:text-xs font-bold uppercase text-slate-400">Gross Profit</p>
          <h3 className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{fmt(totalGrossProfit)}</h3>
        </div>
        <div className="p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] sm:text-xs font-bold uppercase text-slate-400">Avg Order</p>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-white mt-1">{fmt(avgOrderValue)}</h3>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full scrollbar-none py-0.5">
          <span className="text-xs font-bold text-slate-400 px-1 sm:px-2 shrink-0">Payment:</span>
          {['ALL', 'Cash', 'UPI / Online', 'Credit'].map(method => (
            <button
              key={method}
              onClick={() => setFilterPayment(method)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                filterPayment === method
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {method}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <Table
        columns={columns}
        data={filteredSales}
        searchPlaceholder="Search invoices, customer names..."
        emptyMessage="No sales recorded yet."
      />

      {/* Receipt Modal */}
      {receiptModalOpen && selectedOrder && (
        <Modal
          isOpen={receiptModalOpen}
          onClose={() => setReceiptModalOpen(false)}
          title={`Order Receipt — #${selectedOrder.invoiceNumber}`}
        >
          <div className="space-y-4 pt-2">
            <div id="printable-receipt-history" className="p-5 bg-white text-slate-900 border border-slate-200 rounded-2xl font-mono text-xs shadow-inner space-y-3">
              <div className="text-center space-y-0.5 border-b border-dashed border-slate-300 pb-3 flex flex-col items-center">
                <img src={data?.settings?.logo || '/logo.jpg'} alt="Logo" className="w-12 h-12 rounded-xl object-cover mb-2 ring-1 ring-amber-400/40 shadow-xs" />
                <h3 className="font-bold text-sm tracking-wider uppercase">{data?.settings?.companyName || 'BOXY CLOUD KITCHEN'}</h3>
                <p className="text-[11px] text-slate-500">{data?.settings?.tagline || 'Est. 2022'}</p>
                <p className="text-[11px] text-slate-500">Invoice: #{selectedOrder.invoiceNumber}</p>
                <p className="text-[11px] text-slate-500">Date: {new Date(selectedOrder.date).toLocaleString('en-GB')}</p>
                <p className="text-[11px] text-slate-500">Client: {selectedOrder.customerName || 'Walk-in'}</p>
              </div>

              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-slate-200">
                  <span>Item</span>
                  <span>Qty</span>
                  <span>Price</span>
                </div>
                {selectedOrder.items && selectedOrder.items.length > 0 ? (
                  selectedOrder.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center text-[11px]">
                      <span className="truncate max-w-[150px]">{item.productName || item.name}</span>
                      <span className="text-slate-500">{item.quantity}</span>
                      <span className="font-bold">{fmt((Number(item.unitPrice || item.price || 0)) * (Number(item.quantity) || 1))}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-600 text-xs py-1">
                    {selectedOrder.itemsSummary || 'Standard Order'}
                  </div>
                )}
              </div>

              <div className="space-y-1 pt-1 border-b border-dashed border-slate-300 pb-3 text-[11px]">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span>{fmt(selectedOrder.subtotal || selectedOrder.totalAmount)}</span>
                </div>
                {Number(selectedOrder.discount || 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount:</span>
                    <span>-{fmt(selectedOrder.discount)}</span>
                  </div>
                )}
                {Number(selectedOrder.taxAmount || 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax / GST:</span>
                    <span>+{fmt(selectedOrder.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-slate-900 pt-1 border-t border-slate-200">
                  <span>Total Paid ({selectedOrder.paymentMethod}):</span>
                  <span>{fmt(selectedOrder.totalAmount)}</span>
                </div>
              </div>

              <div className="text-center pt-1 text-[11px] text-slate-500">
                <p>{data?.settings?.invoiceFooter || 'Thank you for ordering with Boxy Cloud Kitchen!'}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  icon={Printer}
                  onClick={() => printOrderReceipt(selectedOrder, data?.settings)}
                  className="text-xs"
                >
                  Print
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={Download}
                  onClick={() => handleDownloadPNG(selectedOrder)}
                  isLoading={isDownloadingPNG}
                  className="text-xs"
                  title="Save receipt as PNG image"
                >
                  Save PNG
                </Button>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="primary"
                  icon={Share2}
                  onClick={() => handleSharePNG(selectedOrder)}
                  isLoading={isSharingPNG}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-md shadow-emerald-600/20"
                >
                  Share Bill (PNG) via WhatsApp
                </Button>
                {selectedOrder.status !== 'Cancelled' && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={adminUnlocked ? RotateCcw : Lock}
                    title={cancelTitle}
                    onClick={() => askCancelOrder(selectedOrder, () => setReceiptModalOpen(false))}
                  className="text-rose-600 border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  Cancel & Restock
                </Button>
              )}
              {selectedOrder.status === 'Cancelled' && (
                <Button
                  size="sm"
                  variant="outline"
                  icon={adminUnlocked ? Trash2 : Lock}
                  title={deleteTitle}
                  onClick={() => askDeleteOrder(selectedOrder, () => setReceiptModalOpen(false))}
                  className="text-rose-600 border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  Remove Order
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => setReceiptModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      </Modal>
      )}
      <WhatsAppShareDialog share={desktopShare} onClose={() => setDesktopShare(null)} />
    </div>
  );
};
