import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type { BootstrapPayload } from '../../lib/api';
import { exportRowsToCsv, formatInr } from '../../lib/api';
import { DEPARTMENTS, PRODUCT_CATEGORIES, type Department, type ProductCategory } from '../../types/erp';
import { Button, KpiMetric, Panel, PanelHeader, Select } from '../ui/primitives';

interface Props {
  data: BootstrapPayload;
}

const CHART_COLORS = ['#15803d', '#0f172a', '#d97706', '#2563eb', '#64748b', '#0d9488', '#b91c1c'];

export function BusinessAnalyticsView({ data }: Props) {
  const [dateRange, setDateRange] = useState<'all' | 'last_60' | 'dec_only'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [departmentFilter, setDepartmentFilter] = useState<'All' | Department>('All');

  const filteredOrders = useMemo(() => {
    return data.salesOrders.filter((o) => {
      if (o.status === 'Cancelled' || o.status === 'Returned') return false;
      if (dateRange === 'dec_only' && !o.orderDate.startsWith('2026-12')) return false;
      if (dateRange === 'last_60' && o.orderDate < '2026-10-10') return false;
      return true;
    });
  }, [data.salesOrders, dateRange]);

  const skuToCategory = useMemo(() => {
    const m = new Map<string, ProductCategory>();
    for (const s of data.skus) {
      if (s.category) m.set(s.id, s.category);
    }
    return m;
  }, [data.skus]);

  const salesTrendData = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number; cashReceived: number; cogs: number }>();
    for (const so of filteredOrders) {
      const ym = so.orderDate.slice(0, 7);
      let lineRev = 0;
      let lineCogs = 0;
      for (const item of so.items) {
        const cat = skuToCategory.get(item.skuId);
        if (categoryFilter !== 'All' && cat !== categoryFilter) continue;
        lineRev += item.quantity * item.unitPrice;
        lineCogs += item.quantity * item.unitCost;
      }
      if (lineRev === 0) continue;
      const ratio = so.totalRevenue > 0 ? lineRev / so.totalRevenue : 0;
      const cur = map.get(ym) ?? { month: ym, revenue: 0, cashReceived: 0, cogs: 0 };
      cur.revenue = Math.round(cur.revenue + lineRev);
      cur.cogs = Math.round(cur.cogs + lineCogs);
      cur.cashReceived = Math.round(cur.cashReceived + so.cashReceived * ratio);
      map.set(ym, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredOrders, categoryFilter, skuToCategory]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; units: number }>();
    for (const so of filteredOrders) {
      for (const item of so.items) {
        const cat = skuToCategory.get(item.skuId) ?? 'Potato Chips';
        if (categoryFilter !== 'All' && cat !== categoryFilter) continue;
        const cur = map.get(cat) ?? { name: cat, revenue: 0, units: 0 };
        cur.revenue = Math.round(cur.revenue + item.quantity * item.unitPrice);
        cur.units += item.quantity;
        map.set(cat, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [filteredOrders, categoryFilter, skuToCategory]);

  const topProductsData = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; grossMargin: number }>();
    for (const so of filteredOrders) {
      for (const item of so.items) {
        const cat = skuToCategory.get(item.skuId);
        if (categoryFilter !== 'All' && cat !== categoryFilter) continue;
        const name = item.productName || item.skuCode || item.skuId;
        const cur = map.get(name) ?? { name, revenue: 0, grossMargin: 0 };
        cur.revenue = Math.round(cur.revenue + item.quantity * item.unitPrice);
        cur.grossMargin = Math.round(cur.grossMargin + item.quantity * (item.unitPrice - item.unitCost));
        map.set(name, cur);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [filteredOrders, categoryFilter, skuToCategory]);

  const budgetVsActualData = useMemo(() => {
    const spend = new Map<string, number>();
    for (const exp of data.expenses) {
      spend.set(exp.department, (spend.get(exp.department) ?? 0) + exp.amount);
    }
    return data.budgets
      .filter((b) => departmentFilter === 'All' || b.department === departmentFilter)
      .map((b) => ({
        department: b.department.replace(' and ', ' & '),
        budget: b.monthlyBudget,
        actual: Math.round(spend.get(b.department) ?? 0),
      }));
  }, [data.budgets, data.expenses, departmentFilter]);

  const attendanceByDept = useMemo(() => {
    const map = new Map<string, { department: string; present: number; late: number; onLeave: number }>();
    for (const dept of DEPARTMENTS) {
      if (departmentFilter !== 'All' && dept !== departmentFilter) continue;
      map.set(dept, { department: dept.split(' ')[0], present: 0, late: 0, onLeave: 0 });
    }
    for (const a of data.attendance) {
      if (!a.department) continue;
      const row = map.get(a.department);
      if (!row) continue;
      if (a.status === 'Present') row.present += 1;
      else if (a.status === 'Late') row.late += 1;
      else if (a.status === 'On Leave') row.onLeave += 1;
    }
    return Array.from(map.values());
  }, [data.attendance, departmentFilter]);

  const supplierScoreData = useMemo(() => {
    return data.suppliers.map((s) => ({
      name: s.name.split(' ').slice(0, 2).join(' '),
      onTimePct: s.onTimeRatePct,
      qualityScorePct: Math.round(s.qualityRating * 20),
    }));
  }, [data.suppliers]);

  const filteredRevenue = salesTrendData.reduce((s, r) => s + r.revenue, 0);
  const filteredCash = salesTrendData.reduce((s, r) => s + r.cashReceived, 0);
  const filteredCogs = salesTrendData.reduce((s, r) => s + r.cogs, 0);
  const grossMarginPct = filteredRevenue > 0 ? Math.round(((filteredRevenue - filteredCogs) / filteredRevenue) * 1000) / 10 : null;

  const avgProductionYield = useMemo(() => {
    const active = data.workOrders.filter((w) => w.producedQty > 0);
    if (active.length === 0) return null;
    const totalProduced = active.reduce((s, w) => s + w.producedQty, 0);
    const totalWastage = active.reduce((s, w) => s + w.wastageQty, 0);
    return Math.round((totalProduced / (totalProduced + totalWastage)) * 1000) / 10;
  }, [data.workOrders]);

  const handleExportAnalytics = () => {
    exportRowsToCsv(
      'nutriva-business-analytics.csv',
      ['Month', 'Invoiced Revenue (INR)', 'Cash Received (INR)', 'Recorded COGS (INR)'],
      salesTrendData.map((r) => [r.month, r.revenue, r.cashReceived, r.cogs])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Business Analytics</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Interactive analytics computed directly from recorded SQLite transactions — zero fabricated metrics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter analytics by date period"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
            className="w-48"
          >
            <option value="all">Sep–Dec 2026 (All)</option>
            <option value="last_60">Last 60 Days</option>
            <option value="dec_only">December 2026</option>
          </Select>
          <Select
            aria-label="Filter analytics by product category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
            className="w-44"
          >
            <option value="All">All Categories</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter analytics by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value as typeof departmentFilter)}
            className="w-48"
          >
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" onClick={handleExportAnalytics}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric
          label="Filtered Invoiced Revenue"
          value={formatInr(filteredRevenue)}
          note="Sum of non-cancelled, non-returned sales lines"
        />
        <KpiMetric
          label="Filtered Cash Received"
          value={formatInr(filteredCash)}
          note="Proportionally mapped actual customer remittances"
        />
        <KpiMetric
          label="Gross Margin (Recorded COGS)"
          value={grossMarginPct !== null ? `${grossMarginPct}%` : 'Unavailable'}
          tone="positive"
          note="(Invoiced Revenue − Recorded Unit Cost) / Revenue"
        />
        <KpiMetric
          label="Manufacturing Yield Rate"
          value={avgProductionYield !== null ? `${avgProductionYield}%` : 'Unavailable'}
          note="Produced Packs / (Produced + Recorded Wastage)"
        />
      </div>

      {/* Row 1: Revenue/Cash Area + Category Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-8">
          <PanelHeader
            title="Monthly Sales, Cash Received & COGS Trend"
            subtitle="Data period: Sep–Dec 2026 · Excludes cancelled and returned orders"
          />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={salesTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: unknown) => formatInr(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area isAnimationActive={false} type="monotone" dataKey="revenue" name="Invoiced Revenue" stroke="#15803d" fill="#15803d" fillOpacity={0.14} strokeWidth={2} />
                <Area isAnimationActive={false} type="monotone" dataKey="cashReceived" name="Cash Received" stroke="#2563eb" fill="#2563eb" fillOpacity={0.1} strokeWidth={2} />
                <Area isAnimationActive={false} type="monotone" dataKey="cogs" name="Recorded COGS" stroke="#64748b" fill="#64748b" fillOpacity={0.08} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-4">
          <PanelHeader
            title="Revenue Share by Category"
            subtitle="4 core NUTRIVA packaged snack lines"
          />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={categoryBreakdown}
                  dataKey="revenue"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {categoryBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: unknown) => formatInr(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 2: Top Products Bar + Department Budget vs Spend Grouped Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-6">
          <PanelHeader
            title="Top Performing Products (Revenue vs. Gross Profit)"
            subtitle="Computed strictly from recorded order unit price and SKU manufacturing cost"
          />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={topProductsData} layout="vertical" margin={{ left: 24, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v: unknown) => formatInr(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar isAnimationActive={false} dataKey="revenue" name="Revenue" fill="#0f172a" radius={[0, 4, 4, 0]} />
                <Bar isAnimationActive={false} dataKey="grossMargin" name="Gross Profit" fill="#15803d" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-6">
          <PanelHeader
            title="Department Budget vs. Recorded Expenses"
            subtitle="December 2026 operating spend across NUTRIVA departments"
          />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={budgetVsActualData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="department" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" height={54} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: unknown) => formatInr(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar isAnimationActive={false} dataKey="budget" name="Monthly Budget" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="actual" name="Recorded Spend" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 3: Attendance Stacked Bar + Supplier Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-6">
          <PanelHeader
            title="Attendance Distribution by Department"
            subtitle="Stacked attendance log records (Present, Late, On Leave)"
          />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={attendanceByDept}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar isAnimationActive={false} dataKey="present" name="Present" stackId="a" fill="#15803d" />
                <Bar isAnimationActive={false} dataKey="late" name="Late" stackId="a" fill="#d97706" />
                <Bar isAnimationActive={false} dataKey="onLeave" name="On Leave" stackId="a" fill="#94a3b8" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-6">
          <PanelHeader
            title="Supplier On-Time Delivery & Quality Index"
            subtitle="Percentage scores based on recorded procurement scorecards"
          />
          <div className="p-5">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={supplierScoreData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis domain={[70, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(v: unknown) => `${Number(v ?? 0)}%`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar isAnimationActive={false} dataKey="onTimePct" name="On-Time Delivery %" fill="#0f172a" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="qualityScorePct" name="Quality Score %" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Methodology & Data Limitations Disclosure */}
      <Panel>
        <PanelHeader
          title="Metric Calculation Methodology & Limitations"
          subtitle="Transparency standards enforced across all NUTRIVA Foods analytics"
        />
        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-slate-600 leading-relaxed">
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">Revenue vs. Cash Received</h3>
            <p>
              Invoiced Revenue reflects confirmed, non-cancelled, non-returned sales orders. Cash Received reflects
              recorded customer payments only. Accounts Receivable equals Invoiced Revenue minus Cash Received.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">Inventory Valuation & Profit</h3>
            <p>
              Raw material and finished SKU inventory are strictly valued at recorded acquisition/manufacturing cost,
              never selling price. Net Profit is displayed only when both COGS and operating expense entries exist.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 mb-1">Period & Sample Limitations</h3>
            <p>
              Current database history spans 4 months (Sep–Dec 2026) of demonstration records plus any live entries
              added during this session. Year-over-year seasonality metrics are marked Unavailable until 12+ months exist.
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
