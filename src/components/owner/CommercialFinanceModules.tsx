import React, { useMemo, useState } from 'react';
import { CreditCard, Plus, RotateCcw, Search, ShoppingCart, Truck } from 'lucide-react';
import { apiRequest, formatInr, formatInrExact, type BootstrapPayload } from '../../lib/api';
import { DEPARTMENTS, type Department } from '../../types/erp';
import {
  Button,
  FieldLabel,
  InlineBanner,
  Input,
  KpiMetric,
  Modal,
  Panel,
  PanelHeader,
  RecordOriginText,
  Select,
  StatusText,
} from '../ui/primitives';

interface SharedProps {
  data: BootstrapPayload;
  onRefresh: (next: BootstrapPayload) => void;
}

// ==========================================
// 1. CUSTOMER RELATIONSHIP MANAGEMENT (CRM)
// ==========================================

export function CrmView({ data, onRefresh }: SharedProps) {
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [segment, setSegment] = useState('Regional Distributor');
  const [city, setCity] = useState('Pune');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [creditLimit, setCreditLimit] = useState('400000');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filtered = data.customers.filter((c) =>
    `${c.name} ${c.city} ${c.segment} ${c.contactPerson}`.toLowerCase().includes(search.toLowerCase())
  );

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const next = await apiRequest('/api/customers', {
        method: 'POST',
        body: { name, segment, city, contactPerson, phone, creditLimit: Number(creditLimit) },
      });
      onRefresh(next);
      setSuccess(`Added customer ${name} (${city}).`);
      setShowModal(false);
      setName('');
      setContactPerson('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add customer.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Customer Relationship Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Maharashtra distributors, supermarket chains, institutional accounts, and credit exposure tracking.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowModal(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Add Customer
        </Button>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <Panel>
        <PanelHeader
          title="Active Trade Accounts"
          subtitle={`${data.customers.length} B2B distributors & retail partners`}
          action={
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
              <Input
                aria-label="Search customers"
                placeholder="Search customer or city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 w-56"
              />
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Account</th>
                <th className="py-2.5 px-4 font-medium">Segment · City</th>
                <th className="py-2.5 px-4 font-medium">Primary Contact</th>
                <th className="py-2.5 px-4 font-medium text-right">Credit Limit</th>
                <th className="py-2.5 px-4 font-medium text-right">Receivable</th>
                <th className="py-2.5 px-4 font-medium">Last Order</th>
                <th className="py-2.5 px-4 font-medium">Origin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs font-mono text-slate-400">{c.customerCode}</div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    {c.segment} · {c.city}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-700">
                    <div>{c.contactPerson}</div>
                    <div className="text-slate-400">{c.phone}</div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">{formatInr(c.creditLimit)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                    <StatusText
                      label={formatInr(c.outstandingBalance)}
                      tone={c.outstandingBalance > c.creditLimit * 0.25 ? 'warning' : 'neutral'}
                    />
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{c.lastOrderDate}</td>
                  <td className="py-2.5 px-4">
                    <RecordOriginText isDemo={c.isDemo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal open={showModal} title="Add Trade Customer" onClose={() => setShowModal(false)}>
        <form onSubmit={handleAddCustomer} className="space-y-4">
          <div>
            <FieldLabel htmlFor="c-name">Business Name</FieldLabel>
            <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="c-seg">Segment</FieldLabel>
              <Select id="c-seg" value={segment} onChange={(e) => setSegment(e.target.value)}>
                <option value="Regional Distributor">Regional Distributor</option>
                <option value="Supermarket Chain">Supermarket Chain</option>
                <option value="Wholesale Kirana">Wholesale Kirana</option>
                <option value="Institutional Buyer">Institutional Buyer</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="c-city">City / Area</FieldLabel>
              <Input id="c-city" value={city} onChange={(e) => setCity(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="c-person">Contact Person</FieldLabel>
              <Input id="c-person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="c-phone">Phone</FieldLabel>
              <Input id="c-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 XXXXX XXXXX" />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="c-credit">Credit Limit (₹)</FieldLabel>
            <Input id="c-credit" type="number" min={50000} value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Customer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 2. SALES & ORDER MANAGEMENT (FEFO + PAYMENTS + RETURNS)
// ==========================================

export function SalesOrdersView({ data, onRefresh }: SharedProps) {
  const [statusFilter, setStatusFilter] = useState('All');
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [paymentOrderId, setPaymentOrderId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [customerId, setCustomerId] = useState(data.customers[0]?.id ?? '');
  const [skuId, setSkuId] = useState(data.skus[0]?.id ?? '');
  const [quantity, setQuantity] = useState('120');
  const [routeZone, setRouteZone] = useState('Pune West');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filtered = data.salesOrders.filter((o) => statusFilter === 'All' || o.status === statusFilter);
  const selectedPaymentOrder = data.salesOrders.find((o) => o.id === paymentOrderId) ?? null;

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/sales-orders', {
        method: 'POST',
        body: { customerId, skuId, quantity: Number(quantity), routeZone },
      });
      onRefresh(next);
      setSuccess('Order created and dispatched with automatic FEFO batch allocation and inventory deduction.');
      setShowOrderModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dispatch order.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPaymentOrder) return;
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest(`/api/sales-orders/${selectedPaymentOrder.id}/payment`, {
        method: 'POST',
        body: { amount: Number(payAmount) },
      });
      onRefresh(next);
      setSuccess(`Recorded cash receipt of ${formatInr(Number(payAmount))} for ${selectedPaymentOrder.orderNumber}.`);
      setPaymentOrderId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment entry failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReturnOrder = async (orderId: string, orderNum: string) => {
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest(`/api/sales-orders/${orderId}/return`, { method: 'POST' });
      onRefresh(next);
      setSuccess(`Processed return for ${orderNum}; returned packs placed into Returns QC Quarantine.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process return.');
    } finally {
      setBusy(false);
    }
  };

  const fin = data.computed.financialSummary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Sales & Order Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            FEFO batch-enforced order dispatch, negative-stock prevention, cash receipt tracking, and QC-gated customer returns.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowOrderModal(true)}>
          <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
          Create & Dispatch Order
        </Button>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Total Invoiced Revenue" value={formatInr(fin.totalRevenue)} note="Excludes returned/cancelled orders" />
        <KpiMetric label="Actual Cash Received" value={formatInr(fin.cashReceived)} tone="positive" note={`${fin.collectionRatePct ?? 0}% collection rate`} />
        <KpiMetric label="Open Receivables" value={formatInr(fin.accountsReceivable)} tone="warning" note="Distinguished from revenue" />
        <KpiMetric
          label="Pending / Delayed Orders"
          value={String(data.salesOrders.filter((o) => o.status === 'Pending' || o.status === 'Delayed').length)}
          note="Active fulfillment queue"
        />
      </div>

      <Panel>
        <PanelHeader
          title="Sales Order Register"
          subtitle="Click Record Cash to log remittance separately from billed revenue"
          action={
            <Select
              aria-label="Filter orders by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-40"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Delivered">Delivered</option>
              <option value="Delayed">Delayed</option>
              <option value="Returned">Returned</option>
            </Select>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Order · Date</th>
                <th className="py-2.5 px-4 font-medium">Customer · Route</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Revenue</th>
                <th className="py-2.5 px-4 font-medium text-right">Cash Received</th>
                <th className="py-2.5 px-4 font-medium">Payment</th>
                <th className="py-2.5 px-4 font-medium">Origin</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((o) => {
                const due = Math.round((o.totalRevenue - o.cashReceived) * 100) / 100;
                return (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-mono text-xs font-medium text-slate-900">{o.orderNumber}</div>
                      <div className="text-xs text-slate-400 font-mono">{o.orderDate}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{o.customerName}</div>
                      <div className="text-xs text-slate-500">
                        {o.routeZone} · {o.items.length} SKU line(s)
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText
                        label={o.status}
                        tone={
                          o.status === 'Delivered'
                            ? 'success'
                            : o.status === 'Delayed' || o.status === 'Returned'
                              ? 'danger'
                              : 'warning'
                        }
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">{formatInr(o.totalRevenue)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{formatInr(o.cashReceived)}</td>
                    <td className="py-2.5 px-4">
                      <StatusText
                        label={o.paymentStatus}
                        tone={o.paymentStatus === 'Paid' ? 'success' : o.paymentStatus === 'Overdue' ? 'danger' : 'warning'}
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <RecordOriginText isDemo={o.isDemo} />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {due > 0 && o.status !== 'Returned' && o.status !== 'Cancelled' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setPaymentOrderId(o.id);
                              setPayAmount(String(due));
                            }}
                          >
                            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                            Record Cash
                          </Button>
                        )}
                        {o.status !== 'Returned' && o.status !== 'Cancelled' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => handleReturnOrder(o.id, o.orderNumber)}
                            aria-label={`Process return for ${o.orderNumber}`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            Return
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={showOrderModal}
        title="Create & Dispatch Sales Order (FEFO Enforced)"
        subtitle="Allocates earliest non-expired QC-approved batches and blocks negative stock"
        onClose={() => setShowOrderModal(false)}
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div>
            <FieldLabel htmlFor="so-cust">Customer Account</FieldLabel>
            <Select id="so-cust" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
              {data.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="so-sku">Finished Product SKU</FieldLabel>
            <Select id="so-sku" value={skuId} onChange={(e) => setSkuId(e.target.value)} required>
              {data.skus.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.productName} {s.packSizeLabel} ({s.skuCode}) — Stock: {s.currentStock} · ₹{s.sellingPrice}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="so-qty">Order Quantity (Packs)</FieldLabel>
              <Input
                id="so-qty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="so-route">Delivery Route</FieldLabel>
              <Input id="so-route" value={routeZone} onChange={(e) => setRouteZone(e.target.value)} required />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowOrderModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Validate FEFO & Dispatch
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedPaymentOrder)}
        title={selectedPaymentOrder ? `Record Cash Payment — ${selectedPaymentOrder.orderNumber}` : 'Record Payment'}
        subtitle={
          selectedPaymentOrder
            ? `Invoiced: ${formatInr(selectedPaymentOrder.totalRevenue)} · Already Received: ${formatInr(selectedPaymentOrder.cashReceived)}`
            : ''
        }
        onClose={() => setPaymentOrderId(null)}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <FieldLabel htmlFor="pay-amt">Cash / NEFT Amount Received (₹)</FieldLabel>
            <Input
              id="pay-amt"
              type="number"
              min={1}
              step="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPaymentOrderId(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save Cash Receipt
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 3. FINANCIAL MANAGEMENT
// ==========================================

export function FinancialView({ data, onRefresh }: SharedProps) {
  const [showExpModal, setShowExpModal] = useState(false);
  const [department, setDepartment] = useState<Department>('Production');
  const [category, setCategory] = useState('Utilities & Power');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fin = data.computed.financialSummary;

  const spendByDept = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of data.expenses) {
      m.set(e.department, (m.get(e.department) ?? 0) + e.amount);
    }
    return m;
  }, [data.expenses]);

  const handleLogExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const next = await apiRequest('/api/expenses', {
        method: 'POST',
        body: { department, category, description, amount: Number(amount), paymentStatus: 'Paid' },
      });
      onRefresh(next);
      setSuccess(`Recorded expense of ${formatInr(Number(amount))} under ${department}.`);
      setShowExpModal(false);
      setDescription('');
      setAmount('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log expense.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Financial Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Strict accounting separation of Invoiced Revenue vs. Cash Received, cost-based inventory valuation, and department budgets.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowExpModal(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Log Expense
        </Button>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Invoiced Revenue" value={formatInr(fin.totalRevenue)} note="Confirmed sales orders (Sep–Dec)" />
        <KpiMetric label="Cash Received" value={formatInr(fin.cashReceived)} tone="positive" note={`Receivables: ${formatInr(fin.accountsReceivable)}`} />
        <KpiMetric label="Recorded COGS" value={formatInr(fin.totalCogs)} note={`Operating Expenses: ${formatInr(fin.totalOperatingExpenses)}`} />
        <KpiMetric
          label="Net Operating Profit"
          value={fin.profitAvailable ? formatInr(fin.netProfit) : 'Unavailable'}
          tone={fin.profitAvailable && (fin.netProfit ?? 0) > 0 ? 'positive' : 'warning'}
          note={fin.profitAvailable ? `Gross ${fin.grossMarginPct}% · Net ${fin.netMarginPct}%` : fin.profitLimitationNote || ''}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-5">
          <PanelHeader title="Department Monthly Budgets vs. Spend" subtitle="Overruns trigger automated finance alerts" />
          <div className="divide-y divide-slate-100">
            {data.budgets.map((b) => {
              const spent = Math.round(spendByDept.get(b.department) ?? 0);
              const pct = Math.round((spent / b.monthlyBudget) * 100);
              const over = spent > b.monthlyBudget;
              return (
                <div key={b.department} className="px-5 py-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-900">{b.department}</span>
                    <span className={`font-mono tabular-nums ${over ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                      {formatInr(spent)} / {formatInr(b.monthlyBudget)} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${over ? 'bg-red-600' : pct > 80 ? 'bg-amber-600' : 'bg-emerald-700'}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="lg:col-span-7">
          <PanelHeader title="Operating Expense Ledger" subtitle="Recorded plant, logistics, compliance, and overhead disbursements" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Code · Date</th>
                  <th className="py-2.5 px-4 font-medium">Department · Category</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-4 font-medium">Origin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                      <div>{ex.expenseCode}</div>
                      <div className="text-slate-400">{ex.date}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">{ex.department}</div>
                      <div>{ex.category}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">{ex.description}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatInr(ex.amount)}
                    </td>
                    <td className="py-2.5 px-4">
                      <RecordOriginText isDemo={ex.isDemo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Modal open={showExpModal} title="Log Operating Expense" onClose={() => setShowExpModal(false)}>
        <form onSubmit={handleLogExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="ex-dept">Department</FieldLabel>
              <Select id="ex-dept" value={department} onChange={(e) => setDepartment(e.target.value as Department)}>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="ex-cat">Category</FieldLabel>
              <Select id="ex-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Utilities & Power">Utilities & Power</option>
                <option value="Logistics & Diesel">Logistics & Diesel</option>
                <option value="Machine Maintenance">Machine Maintenance</option>
                <option value="Packaging Overhead">Packaging Overhead</option>
                <option value="Marketing & Trade">Marketing & Trade</option>
                <option value="Facility & Compliance">Facility & Compliance</option>
              </Select>
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="ex-desc">Description</FieldLabel>
            <Input id="ex-desc" value={description} onChange={(e) => setDescription(e.target.value)} required />
          </div>
          <div>
            <FieldLabel htmlFor="ex-amt">Amount (₹)</FieldLabel>
            <Input id="ex-amt" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowExpModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Record Expense</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 4. SUPPLIER & PROCUREMENT MANAGEMENT
// ==========================================

export function ProcurementView({ data, onRefresh }: SharedProps) {
  const [showPoModal, setShowPoModal] = useState(false);
  const [supplierId, setSupplierId] = useState(data.suppliers[0]?.id ?? '');
  const [rawMaterialId, setRawMaterialId] = useState(data.rawMaterials[0]?.id ?? '');
  const [quantity, setQuantity] = useState('500');
  const [expectedDate, setExpectedDate] = useState('2026-12-15');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const next = await apiRequest('/api/purchase-orders', {
        method: 'POST',
        body: { supplierId, rawMaterialId, quantity: Number(quantity), expectedDate },
      });
      onRefresh(next);
      setSuccess('Purchase Order created and linked to supplier ledger.');
      setShowPoModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create PO.');
    }
  };

  const handleReceivePo = async (poId: string, poNumber: string) => {
    setError(null);
    try {
      const next = await apiRequest(`/api/purchase-orders/${poId}/receive`, { method: 'POST' });
      onRefresh(next);
      setSuccess(`GRN received for ${poNumber}: raw material stock updated and movement logged.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to receive PO.');
    }
  };

  const handlePayPo = async (poId: string, poNumber: string) => {
    setError(null);
    try {
      const next = await apiRequest(`/api/purchase-orders/${poId}/pay`, { method: 'POST' });
      onRefresh(next);
      setSuccess(`Settled supplier invoice for ${poNumber}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settlement failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Supplier & Procurement Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Maharashtra agro/packaging vendors, purchase orders, GRN receipt updates, and supplier payables.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowPoModal(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Raise Purchase Order
        </Button>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <Panel>
        <PanelHeader title="Purchase Orders & GRN Receiving" subtitle="Receiving a PO automatically increments raw material stock" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">PO Number</th>
                <th className="py-2.5 px-4 font-medium">Supplier · Material</th>
                <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                <th className="py-2.5 px-4 font-medium text-right">Total (Cost)</th>
                <th className="py-2.5 px-4 font-medium">Receipt Status</th>
                <th className="py-2.5 px-4 font-medium">Payment</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.purchaseOrders.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900">
                    {po.poNumber}
                    <div className="text-slate-400 font-normal">Exp {po.expectedDate}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{po.rawMaterialName}</div>
                    <div className="text-xs text-slate-500">{po.supplierName}</div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {po.quantity} {po.unit}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">{formatInr(po.totalAmount)}</td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      label={po.status}
                      tone={po.status === 'Received' ? 'success' : po.status === 'Delayed' ? 'danger' : 'warning'}
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      label={po.paymentStatus}
                      tone={po.paymentStatus === 'Paid' ? 'success' : po.paymentStatus === 'Overdue' ? 'danger' : 'neutral'}
                    />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {po.status !== 'Received' && (
                        <Button variant="outline" size="sm" onClick={() => handleReceivePo(po.id, po.poNumber)}>
                          Receive GRN
                        </Button>
                      )}
                      {po.paymentStatus !== 'Paid' && (
                        <Button variant="ghost" size="sm" onClick={() => handlePayPo(po.id, po.poNumber)}>
                          Mark Paid
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Approved Vendor Scorecards" subtitle="On-time delivery percentage, quality rating, and open payables" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Supplier</th>
                <th className="py-2.5 px-4 font-medium">Category · City</th>
                <th className="py-2.5 px-4 font-medium text-right">On-Time %</th>
                <th className="py-2.5 px-4 font-medium text-right">Quality</th>
                <th className="py-2.5 px-4 font-medium text-right">Payable Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{s.name}</div>
                    <div className="text-xs text-slate-500">
                      {s.contactPerson} · {s.phone}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    {s.category} · {s.city}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{s.onTimeRatePct}%</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{s.qualityRating} / 5.0</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">{formatInr(s.payableBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal open={showPoModal} title="Raise Raw Material Purchase Order" onClose={() => setShowPoModal(false)}>
        <form onSubmit={handleCreatePo} className="space-y-4">
          <div>
            <FieldLabel htmlFor="po-sup">Supplier</FieldLabel>
            <Select id="po-sup" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              {data.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="po-rm">Raw Material</FieldLabel>
            <Select id="po-rm" value={rawMaterialId} onChange={(e) => setRawMaterialId(e.target.value)} required>
              {data.rawMaterials.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (Stock: {r.currentStock} {r.unit} · {formatInrExact(r.unitCost)}/{r.unit})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="po-qty">Order Quantity</FieldLabel>
              <Input id="po-qty" type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="po-exp">Expected Delivery</FieldLabel>
              <Input id="po-exp" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} required />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowPoModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Issue Purchase Order</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 5. WAREHOUSE & DISTRIBUTION
// ==========================================

export function WarehouseDistributionView({ data, onRefresh }: SharedProps) {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const updateDispatch = async (id: string, status: string) => {
    setError(null);
    try {
      const next = await apiRequest(`/api/dispatches/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      onRefresh(next);
      setSuccess(`Updated fleet dispatch status to ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update dispatch.');
    }
  };

  const zones = [
    { name: 'Cold Store A (Potatoes & Corn)', temp: '10–12°C · Controlled Humidity', items: data.rawMaterials.filter((r) => r.storageZone === 'Cold Store A').length },
    { name: 'Dry Silos B1/B2 & Spice Vault', temp: 'Ambient Dry < 55% RH', items: data.rawMaterials.filter((r) => r.storageZone.includes('Dry') || r.storageZone.includes('Spice')).length },
    { name: 'FG Zone A–D (FEFO Racks)', temp: 'Palletized FEFO Lanes', items: data.batches.filter((b) => b.qcStatus === 'Approved' && b.availableQty > 0).length },
    { name: 'QC Hold & Returns Quarantine', temp: 'Physically Isolated Bay', items: data.batches.filter((b) => b.qcStatus !== 'Approved' && b.availableQty > 0).length },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Warehouse & Distribution</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Pune, Maharashtra, India storage zone capacity, regional delivery fleet schedule, and live route status.
        </p>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {zones.map((z) => (
          <KpiMetric key={z.name} label={z.name} value={`${z.items} active lots`} note={z.temp} />
        ))}
      </div>

      <Panel>
        <PanelHeader title="Fleet Dispatch Schedule" subtitle="Updating a dispatch to Delivered automatically completes the linked Sales Order" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Dispatch · Order</th>
                <th className="py-2.5 px-4 font-medium">Customer · Route</th>
                <th className="py-2.5 px-4 font-medium">Vehicle · Driver</th>
                <th className="py-2.5 px-4 font-medium">Scheduled</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.dispatches.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-xs">
                    <div className="font-medium text-slate-900">{d.dispatchCode}</div>
                    <div className="text-slate-400">{d.orderNumber}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{d.customerName}</div>
                    <div className="text-xs text-slate-500">{d.route}</div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-700">
                    <div className="font-mono">{d.vehicleNumber}</div>
                    <div className="text-slate-500">{d.driverName}</div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{d.scheduledDate}</td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      label={d.status}
                      tone={d.status === 'Delivered' ? 'success' : d.status === 'Delayed' ? 'danger' : 'warning'}
                    />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {d.status !== 'Delivered' ? (
                      <Button variant="outline" size="sm" onClick={() => updateDispatch(d.id, 'Delivered')}>
                        <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                        Mark Delivered
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">Completed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
