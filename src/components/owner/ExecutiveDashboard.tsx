import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Bell, Factory, Package, ShoppingCart, Sparkles } from 'lucide-react';
import type { BootstrapPayload } from '../../lib/api';
import { formatInr } from '../../lib/api';
import { daysBetweenIso } from '../../lib/businessRules';
import { Button, KpiMetric, Panel, PanelHeader, RecordOriginText, StatusText } from '../ui/primitives';

interface Props {
  data: BootstrapPayload;
  onNavigate: (moduleId: string) => void;
}

export function ExecutiveDashboard({ data, onNavigate }: Props) {
  const fin = data.computed.financialSummary;
  const unreadAlerts = data.notifications.filter((n) => n.status === 'unread');
  const criticalAlerts = data.notifications.filter(
    (n) => n.priority === 'critical' && n.status !== 'resolved' && n.status !== 'dismissed'
  );
  const activeWorkOrders = data.workOrders.filter((w) => w.stage !== 'Completed');
  const expiringBatches = data.batches
    .filter((b) => b.availableQty > 0 && daysBetweenIso(data.todayIso, b.expiryDate) <= data.settings.thresholds.expiryWarningDays)
    .slice(0, 5);

  const monthlySeries = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number; cashReceived: number }>();
    for (const so of data.salesOrders) {
      if (so.status === 'Cancelled' || so.status === 'Returned') continue;
      const ym = so.orderDate.slice(0, 7);
      const cur = map.get(ym) ?? { month: ym, revenue: 0, cashReceived: 0 };
      cur.revenue = Math.round(cur.revenue + so.totalRevenue);
      cur.cashReceived = Math.round(cur.cashReceived + so.cashReceived);
      map.set(ym, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [data.salesOrders]);

  const presentToday = data.attendance.filter(
    (a) => a.date === data.todayIso && (a.status === 'Present' || a.status === 'Late')
  ).length;
  const activeEmployees = data.employees.filter((e) => e.status === 'Active').length;

  return (
    <div className="space-y-6">
      {/* Signature Botanical Emerald & Gold Glass Command Banner */}
      <section className="relative overflow-hidden rounded-2xl glass-brand-hero px-6 py-6 sm:px-7 sm:py-6 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 w-64 h-64 rounded-full border border-amber-200/15"
        />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-amber-200/90">
              {data.settings.location} · As of {data.todayIso}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
              Executive Operations Overview
            </h1>
            <p className="text-sm text-emerald-100/80 mt-1 max-w-2xl">
              Fresh Quality. Reliable Production. Real-time visibility across manufacturing, FEFO inventory, finance, and HR.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('ai-bi')}
              className="bg-white/12 hover:bg-white/22 text-white border-white/25 backdrop-blur-md"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
              AI Intelligence
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigate('sales')}
              className="from-amber-400 via-amber-300 to-lime-300 hover:from-amber-300 hover:to-lime-200 text-emerald-950 font-semibold border-amber-200/80 shadow-[0_6px_18px_rgba(251,191,36,0.28)]"
            >
              <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
              New Sales Order
            </Button>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric
          label="Invoiced Revenue (Sep–Dec)"
          value={formatInr(fin.totalRevenue)}
          note={`Cash Received: ${formatInr(fin.cashReceived)} (${fin.collectionRatePct ?? 0}% collected)`}
        />
        <KpiMetric
          label="Accounts Receivable"
          value={formatInr(fin.accountsReceivable)}
          tone={fin.accountsReceivable > 250000 ? 'warning' : 'neutral'}
          note="Revenue minus actual recorded cash received"
        />
        <KpiMetric
          label="Inventory Valuation (At Cost)"
          value={formatInr(data.computed.totalInventoryValueAtCost)}
          note={`Raw: ${formatInr(data.computed.rawInventoryValuation.totalValueAtCost)} · FG: ${formatInr(data.computed.finishedInventoryValuation.totalValueAtCost)}`}
        />
        <KpiMetric
          label="Net Operating Profit"
          value={fin.profitAvailable ? formatInr(fin.netProfit) : 'Unavailable'}
          tone={fin.profitAvailable && (fin.netProfit ?? 0) > 0 ? 'positive' : 'warning'}
          note={
            fin.profitAvailable
              ? `Gross margin ${fin.grossMarginPct}% · Net margin ${fin.netMarginPct}%`
              : fin.profitLimitationNote || 'Incomplete cost inputs'
          }
        />
      </div>

      {/* Operational Health Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric
          label="Active Work Orders (WIP)"
          value={String(activeWorkOrders.length)}
          note={`${data.workOrders.filter((w) => w.stage === 'Delayed').length} delayed · ${data.workOrders.filter((w) => w.stage === 'Completed').length} completed`}
          tone={data.workOrders.some((w) => w.stage === 'Delayed') ? 'warning' : 'neutral'}
        />
        <KpiMetric
          label="Catalog & SKUs"
          value={`${data.finishedProducts.length} / ${data.skus.length}`}
          note={`20 finished products · ${data.rawMaterials.length} text-tracked raw materials`}
        />
        <KpiMetric
          label="Plant Attendance Today"
          value={`${presentToday} / ${activeEmployees}`}
          note={`${data.leaveRequests.filter((l) => l.status === 'Pending').length} pending leave approvals`}
        />
        <KpiMetric
          label="Rule-Based Alerts"
          value={String(unreadAlerts.length)}
          tone={criticalAlerts.length > 0 ? 'danger' : 'warning'}
          note={`${criticalAlerts.length} critical unresolved warnings`}
        />
      </div>

      {/* Main Split: Revenue vs Cash Trend + Priority Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Panel className="lg:col-span-7 flex flex-col">
          <PanelHeader
            title="Invoiced Revenue vs. Cash Received"
            subtitle="Monthly separation of sales billed and actual cash collected (Sep–Dec 2026)"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('analytics')}>
                Full Analytics
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            }
          />
          <div className="p-5 flex-1 min-h-[280px]">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#15803d" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#15803d" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f172a" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#0f172a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatInr(Number(value ?? 0))}
                  contentStyle={{ borderRadius: 8, borderColor: '#cbd5e1', fontSize: 12 }}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="revenue"
                  name="Invoiced Revenue"
                  stroke="#15803d"
                  strokeWidth={2}
                  fill="url(#revFill)"
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="cashReceived"
                  name="Cash Received"
                  stroke="#0f172a"
                  strokeWidth={2}
                  fill="url(#cashFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5 flex flex-col">
          <PanelHeader
            title="Priority Warnings & Action Queue"
            subtitle="Deterministic rule engine · Zero duplicate unresolved alerts"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('notifications')}>
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                View All ({unreadAlerts.length})
              </Button>
            }
          />
          <div className="divide-y divide-slate-100 flex-1 overflow-y-auto max-h-[310px]">
            {unreadAlerts.slice(0, 6).map((alert) => (
              <div key={alert.id} className="px-5 py-3 hover:bg-slate-50/70 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-900 truncate">{alert.title}</span>
                  <StatusText
                    label={alert.priority.toUpperCase()}
                    tone={alert.priority === 'critical' ? 'danger' : alert.priority === 'high' ? 'warning' : 'neutral'}
                  />
                </div>
                <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">{alert.description}</p>
                <div className="text-xs text-slate-400 mt-1">
                  {alert.category} · {alert.relatedRecordLabel}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Bottom Operational Tables: Active Production + FEFO Expiry Watch */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-7">
          <PanelHeader
            title="Recent Sales & Dispatch Activity"
            subtitle="Live FEFO allocations with Demo vs Live record origin"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('sales')}>
                Manage Orders
              </Button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Order</th>
                  <th className="py-2.5 px-4 font-medium">Customer</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Revenue</th>
                  <th className="py-2.5 px-4 font-medium text-right">Received</th>
                  <th className="py-2.5 px-4 font-medium">Origin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.salesOrders.slice(0, 6).map((so) => (
                  <tr key={so.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-900 font-medium">{so.orderNumber}</td>
                    <td className="py-2.5 px-4 text-slate-800">{so.customerName}</td>
                    <td className="py-2.5 px-4">
                      <StatusText
                        label={so.status}
                        tone={
                          so.status === 'Delivered'
                            ? 'success'
                            : so.status === 'Delayed' || so.status === 'Returned'
                              ? 'danger'
                              : 'warning'
                        }
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatInr(so.totalRevenue)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatInr(so.cashReceived)}
                    </td>
                    <td className="py-2.5 px-4">
                      <RecordOriginText isDemo={so.isDemo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <PanelHeader
            title="FEFO Batch & Expiry Watch"
            subtitle={`Batches expiring within ${data.settings.thresholds.expiryWarningDays} days or expired`}
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('batches')}>
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                Batch Control
              </Button>
            }
          />
          <div className="divide-y divide-slate-100">
            {expiringBatches.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No batches within expiry warning window.</div>
            ) : (
              expiringBatches.map((b) => {
                const daysLeft = daysBetweenIso(data.todayIso, b.expiryDate);
                return (
                  <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {b.productName} ({b.packSizeLabel})
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {b.batchCode} · {b.availableQty} packs · Exp {b.expiryDate}
                      </div>
                    </div>
                    <StatusText
                      label={daysLeft < 0 ? `Expired (${Math.abs(daysLeft)}d)` : `${daysLeft}d left`}
                      tone={daysLeft < 0 ? 'danger' : 'warning'}
                    />
                  </div>
                );
              })
            )}
          </div>
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
            <span>Active Production Runs: {activeWorkOrders.length}</span>
            <button
              type="button"
              onClick={() => onNavigate('manufacturing')}
              className="inline-flex items-center gap-1 text-emerald-700 font-medium hover:underline cursor-pointer"
            >
              <Factory className="w-3.5 h-3.5" aria-hidden="true" />
              Open Floor Plan
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
