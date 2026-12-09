import type {
  AiAnalysisResponse,
  AiRecommendation,
  AuditLogEntry,
  FinishedProduct,
  NotificationThresholds,
  ProductBatch,
  SalesOrder,
} from '../types/erp';
import {
  allocateFefoBatches,
  calculateFinancialSummary,
  calculateInventoryValueAtCost,
  checkBomAvailability,
  daysBetweenIso,
} from './businessRules';
import type { BootstrapPayload } from './api';
import {
  STANDALONE_TODAY_ISO,
  createInitialStandaloneState,
  syncStandaloneNotifications,
  type StandaloneErpState,
} from './standaloneSeed';

const STORAGE_KEY = 'nutriva_foods_erp_standalone_v1';

let memoryState: StandaloneErpState | null = null;

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function loadState(): StandaloneErpState {
  if (memoryState) return memoryState;
  if (hasLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StandaloneErpState;
        if (parsed && parsed.version === 1 && Array.isArray(parsed.finishedProducts) && parsed.finishedProducts.length > 0) {
          memoryState = parsed;
          return memoryState;
        }
      }
    } catch {
      // Ignore corrupt storage and re-seed cleanly
    }
  }
  memoryState = createInitialStandaloneState();
  persistState(memoryState);
  return memoryState;
}

function persistState(state: StandaloneErpState): void {
  memoryState = state;
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Quota exceeded or private browsing — keep in memory for the active session
    }
  }
}

export function resetStandaloneMemoryForTests(): void {
  memoryState = null;
  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

function appendAudit(
  state: StandaloneErpState,
  actor: string,
  portal: AuditLogEntry['portal'],
  action: string,
  entityType: string,
  entityId: string,
  details: string
): void {
  state.auditLogs.unshift({
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actor,
    portal,
    action,
    entityType,
    entityId,
    details,
  });
  if (state.auditLogs.length > 150) {
    state.auditLogs = state.auditLogs.slice(0, 150);
  }
}

function buildPayload(state: StandaloneErpState): BootstrapPayload {
  // Ensure finishedProducts.skus stays synced with state.skus
  const skusByProd = new Map<string, typeof state.skus>();
  for (const s of state.skus) {
    const arr = skusByProd.get(s.productId) ?? [];
    arr.push(s);
    skusByProd.set(s.productId, arr);
  }
  const finishedProducts = state.finishedProducts.map((p) => ({
    ...p,
    skus: skusByProd.get(p.id) ?? [],
  }));

  const rawInventoryValuation = calculateInventoryValueAtCost(
    state.rawMaterials.map((r) => ({ id: r.id, name: r.name, quantity: r.currentStock, unitCost: r.unitCost }))
  );
  const finishedInventoryValuation = calculateInventoryValueAtCost(
    state.skus.map((s) => ({
      id: s.id,
      name: `${s.productName} (${s.packSizeLabel})`,
      quantity: s.currentStock,
      unitCost: s.manufacturingCost,
    }))
  );
  const financialSummary = calculateFinancialSummary(state.salesOrders, state.expenses);

  const payload: BootstrapPayload = {
    todayIso: state.todayIso,
    settings: state.settings,
    employees: state.employees,
    attendance: state.attendance,
    tasks: state.tasks,
    leaveRequests: state.leaveRequests,
    payslips: state.payslips,
    announcements: state.announcements,
    rawMaterials: state.rawMaterials,
    finishedProducts,
    skus: state.skus,
    batches: state.batches,
    bomItems: state.bomItems,
    workOrders: state.workOrders,
    qualityInspections: state.qualityInspections,
    stockMovements: state.stockMovements.slice(0, 120),
    customers: state.customers,
    salesOrders: state.salesOrders,
    suppliers: state.suppliers,
    purchaseOrders: state.purchaseOrders,
    expenses: state.expenses,
    budgets: state.budgets,
    dispatches: state.dispatches,
    workflowRules: state.workflowRules,
    notifications: state.notifications,
    auditLogs: state.auditLogs,
    computed: {
      rawInventoryValuation,
      finishedInventoryValuation,
      totalInventoryValueAtCost:
        Math.round((rawInventoryValuation.totalValueAtCost + finishedInventoryValuation.totalValueAtCost) * 100) / 100,
      financialSummary,
    },
  };
  return JSON.parse(JSON.stringify(payload)) as BootstrapPayload;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildPackagingSvgDataUri(product: FinishedProduct, logoHref: string): string {
  const n = product.name.toLowerCase();
  let primary = '#1E3A8A';
  let secondary = '#172554';
  let accent = '#FACC15';
  let packStyle: 'pouch' | 'box' | 'gusset' | 'kraft' = 'pouch';
  let badgeText = 'FRESH QUALITY PACK';

  if (product.category === 'Potato Chips') {
    packStyle = 'pouch';
    if (n.includes('masala')) { primary = '#991B1B'; secondary = '#7F1D1D'; accent = '#F59E0B'; badgeText = 'KETTLE CRISP · SPICED'; }
    else if (n.includes('cream')) { primary = '#166534'; secondary = '#14532D'; accent = '#A7F3D0'; badgeText = 'SAVORY HERB & CREAM'; }
    else if (n.includes('tomato')) { primary = '#B91C1C'; secondary = '#991B1B'; accent = '#FDE68A'; badgeText = 'SUN-RIPENED TANGY'; }
    else if (n.includes('peri')) { primary = '#C2410C'; secondary = '#9A3412'; accent = '#FDE047'; badgeText = 'ZESTY PERI PERI'; }
    else { primary = '#1E3A8A'; secondary = '#172554'; accent = '#FACC15'; badgeText = 'CLASSIC GOLDEN SALT'; }
  } else if (product.category === 'Biscuits and Cookies') {
    packStyle = 'box';
    if (n.includes('chocolate')) { primary = '#451A03'; secondary = '#290F02'; accent = '#F59E0B'; badgeText = 'DUTCH COCOA BAKED'; }
    else if (n.includes('butter')) { primary = '#92400E'; secondary = '#78350F'; accent = '#FDE68A'; badgeText = 'CULTURED BUTTER RICH'; }
    else if (n.includes('vanilla')) { primary = '#1D4ED8'; secondary = '#1E3A8A'; accent = '#FEF3C7'; badgeText = 'SMOOTH VANILLA CREME'; }
    else if (n.includes('coconut')) { primary = '#0F766E'; secondary = '#115E59'; accent = '#CCFBF1'; badgeText = 'TOASTED COCONUT CRUNCH'; }
    else { primary = '#B45309'; secondary = '#92400E'; accent = '#FEF08A'; badgeText = 'EVERYDAY ENERGY BAKE'; }
  } else if (product.category === 'Namkeen and Mixtures') {
    packStyle = 'gusset';
    if (n.includes('bhujia')) { primary = '#B45309'; secondary = '#78350F'; accent = '#FDE047'; badgeText = 'FINE SPICED BHUJIA'; }
    else if (n.includes('khatta')) { primary = '#047857'; secondary = '#065F46'; accent = '#FCD34D'; badgeText = 'SWEET & TANGY MIX'; }
    else if (n.includes('spicy')) { primary = '#991B1B'; secondary = '#7F1D1D'; accent = '#FB923C'; badgeText = 'BOLD CHILI MIXTURE'; }
    else if (n.includes('boondi')) { primary = '#A16207'; secondary = '#713F12'; accent = '#FDE68A'; badgeText = 'CRISP MASALA PEARLS'; }
    else { primary = '#C2410C'; secondary = '#9A3412'; accent = '#FED7AA'; badgeText = 'CLASSIC BESAN SEV'; }
  } else {
    packStyle = 'kraft';
    if (n.includes('peri')) { primary = '#9A3412'; secondary = '#7C2D12'; accent = '#FDE047'; badgeText = 'DRY ROASTED · PERI PERI'; }
    else if (n.includes('corn')) { primary = '#A16207'; secondary = '#713F12'; accent = '#FEF08A'; badgeText = 'CRUNCHY ROASTED CORN'; }
    else if (n.includes('chana')) { primary = '#3F6212'; secondary = '#365314'; accent = '#D9F99D'; badgeText = 'HIGH-PROTEIN ROASTED'; }
    else { primary = '#78350F'; secondary = '#451A03'; accent = '#FDE68A'; badgeText = 'DRY ROASTED CRUNCH'; }
  }

  const primarySkuSize = product.skus?.[0]?.packSizeLabel ?? '100g';
  const titleLines = product.name.length > 16
    ? [product.name.slice(0, product.name.lastIndexOf(' ')), product.name.slice(product.name.lastIndexOf(' ') + 1)]
    : [product.name, ''];
  const isBox = packStyle === 'box';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#E2E8F0"/></linearGradient>
    <linearGradient id="packBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${primary}"/><stop offset="55%" stop-color="${secondary}"/><stop offset="100%" stop-color="#0F172A"/></linearGradient>
    <clipPath id="logoClip"><rect x="200" y="138" width="200" height="82" rx="10"/></clipPath>
  </defs>
  <rect width="600" height="720" fill="url(#bgGrad)"/>
  <ellipse cx="300" cy="656" rx="175" ry="18" fill="#0F172A" opacity="0.14"/>
  ${isBox
    ? `<rect x="112" y="72" width="376" height="568" rx="18" fill="url(#packBody)"/>`
    : `<path d="M132 76 L468 76 L486 604 Q486 640 448 640 L152 640 Q114 640 114 604 Z" fill="url(#packBody)"/>`
  }
  <rect x="188" y="128" width="224" height="102" rx="14" fill="#FFFFFF" opacity="0.97"/>
  ${logoHref.startsWith('data:image/')
    ? `<image href="${logoHref}" x="200" y="138" width="200" height="82" preserveAspectRatio="xMidYMid meet" clip-path="url(#logoClip)"/>`
    : `<text x="300" y="176" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="24" font-weight="800" fill="#14532D">NUTRIVA</text><text x="300" y="200" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14" font-weight="600" fill="#7D8820">Foods</text>`
  }
  <rect x="160" y="252" width="280" height="28" rx="4" fill="${accent}" opacity="0.2"/>
  <text x="300" y="271" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="2" fill="${accent}">${escapeXml(badgeText)}</text>
  <text x="300" y="336" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF">${escapeXml(titleLines[0])}</text>
  ${titleLines[1] ? `<text x="300" y="376" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="34" font-weight="800" fill="${accent}">${escapeXml(titleLines[1])}</text>` : ''}
  <g transform="translate(300, 472)">
    <circle r="76" fill="#FFFFFF" opacity="0.09"/>
    <circle r="58" fill="${accent}" opacity="0.22"/>
    <circle r="42" fill="#FFFFFF" opacity="0.92"/>
    <text y="-4" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="700" fill="#0F172A">${escapeXml(product.category.toUpperCase().slice(0, 14))}</text>
    <text y="16" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="${primary}">${escapeXml(primarySkuSize)}</text>
  </g>
  <rect x="150" y="574" width="18" height="18" rx="2" fill="#FFFFFF" stroke="#15803D" stroke-width="2"/>
  <circle cx="159" cy="583" r="5" fill="#15803D"/>
  <text x="178" y="587" font-family="DM Sans, Arial, sans-serif" font-size="11" font-weight="600" fill="#E2E8F0">100% Vegetarian · Pune, India</text>
  <text x="450" y="587" text-anchor="end" font-family="monospace" font-size="11" font-weight="600" fill="${accent}">${escapeXml(product.productCode)}</text>
  <text x="300" y="616" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="10.5" fill="#CBD5E1">Fresh Quality. Reliable Production. · NUTRIVA Foods</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildStandaloneAiSnapshot(): Record<string, unknown> {
  const payload = buildPayload(loadState());
  const monthMap = new Map<string, { month: string; revenue: number; cashReceived: number; cogs: number; orders: number }>();
  for (const so of payload.salesOrders) {
    if (so.status === 'Cancelled' || so.status === 'Returned') continue;
    const ym = so.orderDate.slice(0, 7);
    const cur = monthMap.get(ym) ?? { month: ym, revenue: 0, cashReceived: 0, cogs: 0, orders: 0 };
    cur.revenue = Math.round((cur.revenue + so.totalRevenue) * 100) / 100;
    cur.cashReceived = Math.round((cur.cashReceived + so.cashReceived) * 100) / 100;
    cur.cogs = Math.round((cur.cogs + so.totalCogs) * 100) / 100;
    cur.orders += 1;
    monthMap.set(ym, cur);
  }
  const prodRev = new Map<string, { productName: string; unitsSold: number; revenue: number }>();
  for (const so of payload.salesOrders) {
    if (so.status === 'Cancelled' || so.status === 'Returned') continue;
    for (const item of so.items) {
      const key = item.productName || item.skuCode || item.skuId;
      const cur = prodRev.get(key) ?? { productName: key, unitsSold: 0, revenue: 0 };
      cur.unitsSold += item.quantity;
      cur.revenue = Math.round((cur.revenue + item.quantity * item.unitPrice) * 100) / 100;
      prodRev.set(key, cur);
    }
  }
  const spendByDept = new Map<string, number>();
  for (const e of payload.expenses) {
    spendByDept.set(e.department, (spendByDept.get(e.department) ?? 0) + e.amount);
  }
  return {
    asOfDate: payload.todayIso,
    companyName: payload.settings.companyName,
    financialSummary: payload.computed.financialSummary,
    inventoryValuation: {
      rawMaterialValueAtCost: payload.computed.rawInventoryValuation.totalValueAtCost,
      finishedGoodsValueAtCost: payload.computed.finishedInventoryValuation.totalValueAtCost,
      totalInventoryValueAtCost: payload.computed.totalInventoryValueAtCost,
    },
    monthlySalesTrend: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    topProducts: Array.from(prodRev.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    lowStockRawMaterials: payload.rawMaterials
      .filter((r) => r.currentStock <= r.minStock * 1.15)
      .map((r) => ({ code: r.code, name: r.name, stock: r.currentStock, minStock: r.minStock, unit: r.unit, unitCost: r.unitCost })),
    lowStockSkus: payload.skus
      .filter((s) => s.currentStock <= s.minStock * 1.15)
      .map((s) => ({ skuCode: s.skuCode, product: s.productName, packSize: s.packSizeLabel, stock: s.currentStock, minStock: s.minStock })),
    expiringAndExpiredBatches: payload.batches
      .filter((b) => b.availableQty > 0 && daysBetweenIso(payload.todayIso, b.expiryDate) <= 20)
      .map((b) => ({ batchCode: b.batchCode, product: b.productName, expiryDate: b.expiryDate, qty: b.availableQty, qcStatus: b.qcStatus })),
    productionStatus: payload.workOrders.map((w) => ({
      orderNumber: w.orderNumber,
      product: w.productName,
      stage: w.stage,
      plannedQty: w.plannedQty,
      producedQty: w.producedQty,
      wastagePct: w.wastagePct,
      shortageNote: w.materialShortageNote,
    })),
    qualityMetrics: {
      totalInspections: payload.qualityInspections.length,
      approved: payload.qualityInspections.filter((q) => q.result === 'Approved').length,
      holdOrRejected: payload.qualityInspections.filter((q) => q.result !== 'Approved').length,
    },
    hrAndAttendance: {
      totalEmployees: payload.employees.length,
      activeEmployees: payload.employees.filter((e) => e.status === 'Active').length,
      pendingLeaves: payload.leaveRequests.filter((l) => l.status === 'Pending').length,
      overdueTasks: payload.tasks.filter((t) => t.status !== 'Completed' && t.dueDate < payload.todayIso).length,
    },
    activeAlertCounts: {
      unread: payload.notifications.filter((n) => n.status === 'unread').length,
      critical: payload.notifications.filter((n) => n.priority === 'critical' && n.status !== 'resolved' && n.status !== 'dismissed').length,
    },
    supplierPerformance: payload.suppliers.map((s) => ({
      name: s.name,
      category: s.category,
      onTimeRatePct: s.onTimeRatePct,
      qualityRating: s.qualityRating,
      payableBalance: s.payableBalance,
    })),
    customerReceivables: payload.customers
      .filter((c) => c.outstandingBalance > 0)
      .map((c) => ({ name: c.name, city: c.city, outstanding: c.outstandingBalance, creditLimit: c.creditLimit })),
    departmentBudgetsVsSpend: payload.budgets.map((b) => ({
      department: b.department,
      monthlyBudget: b.monthlyBudget,
      recordedSpend: spendByDept.get(b.department) ?? 0,
    })),
  };
}

export function buildDeterministicBiFallback(params: {
  mode: 'performance' | 'forecast' | 'inventory_production' | 'risks' | 'qa' | 'what_if';
  question?: string;
  whatIfScenario?: {
    demandGrowthPct?: number;
    rawMaterialCostDeltaPct?: number;
    wastageReductionPct?: number;
    targetCategory?: string;
  };
}): AiAnalysisResponse {
  const payload = buildPayload(loadState());
  const fin = payload.computed.financialSummary;
  const lowRms = payload.rawMaterials.filter((r) => r.currentStock <= r.minStock);
  const lowSkus = payload.skus.filter((s) => s.currentStock <= s.minStock);
  const expiring = payload.batches.filter((b) => b.availableQty > 0 && daysBetweenIso(payload.todayIso, b.expiryDate) <= 15);
  const delayedWos = payload.workOrders.filter((w) => w.stage === 'Delayed');

  const insights: AiRecommendation[] = [];

  if (params.mode === 'what_if') {
    const demandPct = Number(params.whatIfScenario?.demandGrowthPct ?? 12);
    const rmDeltaPct = Number(params.whatIfScenario?.rawMaterialCostDeltaPct ?? 4);
    const wastageRedPct = Number(params.whatIfScenario?.wastageReductionPct ?? 1.5);
    const baseRev = fin.totalRevenue;
    const baseCogs = fin.totalCogs ?? 0;
    const baseOpex = fin.totalOperatingExpenses ?? 0;
    const projRev = Math.round(baseRev * (1 + demandPct / 100));
    const projCogs = Math.round(baseCogs * (1 + demandPct / 100) * (1 + rmDeltaPct / 100) * (1 - wastageRedPct / 100));
    const projNet = Math.round(projRev - projCogs - baseOpex);
    const deltaNet = projNet - (fin.netProfit ?? 0);

    insights.push({
      title: `Projected Net Profit Impact (${deltaNet >= 0 ? '+' : ''}₹${deltaNet.toLocaleString('en-IN')})`,
      category: 'What-If Sensitivity',
      recommendation: `Under +${demandPct}% demand, ${rmDeltaPct >= 0 ? '+' : ''}${rmDeltaPct}% raw material cost, and -${wastageRedPct}% wastage reduction, projected revenue reaches ₹${projRev.toLocaleString('en-IN')} with projected net profit of ₹${projNet.toLocaleString('en-IN')}.`,
      supportingEvidence: `Baseline invoiced revenue ₹${baseRev.toLocaleString('en-IN')}, COGS ₹${baseCogs.toLocaleString('en-IN')}, operating expenses ₹${baseOpex.toLocaleString('en-IN')}.`,
      expectedImpact: `Net margin shifts from ${fin.netMarginPct ?? 0}% to ${projRev > 0 ? Math.round((projNet / projRev) * 1000) / 10 : 0}%.`,
      confidence: 'Medium',
      limitations: 'Linear sensitivity projection based on 4-month Sep–Dec 2026 ledger; assumes fixed operating expenses.',
      requiresHumanApproval: true,
    });
  }

  insights.push(
    {
      title: 'Accelerate Overdue Receivables Collection',
      category: 'Finance & Cash Flow',
      recommendation: `Prioritize collections on ₹${fin.accountsReceivable.toLocaleString('en-IN')} in open receivables to lift cash realization above the current ${fin.collectionRatePct ?? 0}% collection rate.`,
      supportingEvidence: `Invoiced revenue ₹${fin.totalRevenue.toLocaleString('en-IN')} vs cash received ₹${fin.cashReceived.toLocaleString('en-IN')} across ${payload.salesOrders.length} orders.`,
      expectedImpact: 'Improves working capital liquidity for raw material procurement and payroll.',
      confidence: 'High',
      limitations: 'Based on recorded sales order payment ledgers as of 2026-12-09.',
      requiresHumanApproval: true,
    },
    {
      title: `Replenish ${lowRms.length} Low-Stock Raw Materials & ${lowSkus.length} Finished SKUs`,
      category: 'Inventory & Procurement',
      recommendation: lowRms.length > 0
        ? `Expedite purchase orders for ${lowRms.map((r) => `${r.name} (${r.currentStock}/${r.minStock} ${r.unit})`).join(', ')}.`
        : 'All raw materials are currently above safety stock thresholds.',
      supportingEvidence: `Total inventory valued strictly at cost: ₹${payload.computed.totalInventoryValueAtCost.toLocaleString('en-IN')} (Raw ₹${payload.computed.rawInventoryValuation.totalValueAtCost.toLocaleString('en-IN')}, Finished ₹${payload.computed.finishedInventoryValuation.totalValueAtCost.toLocaleString('en-IN')}).`,
      expectedImpact: `Prevents production delays such as ${delayedWos.map((w) => w.orderNumber).join(', ') || 'line stoppages'}.`,
      confidence: 'High',
      limitations: 'Assumes supplier lead times match historical PO averages.',
      requiresHumanApproval: true,
    },
    {
      title: `FEFO Action Required on ${expiring.length} Expiring/Expired Batch(es)`,
      category: 'Batch & Quality Control',
      recommendation: expiring.length > 0
        ? `Quarantine expired stock and prioritize FEFO dispatch for ${expiring.slice(0, 3).map((b) => `${b.batchCode} (Exp ${b.expiryDate})`).join(', ')}.`
        : 'All active batches have >15 days remaining shelf life.',
      supportingEvidence: `${payload.batches.filter((b) => b.qcStatus === 'Quarantined').length} quarantined batch(es) and ${expiring.length} near-expiry/expired lot(s) identified.`,
      expectedImpact: 'Reduces FSSAI compliance exposure and shelf-life write-offs.',
      confidence: 'High',
      limitations: 'Reflects warehouse batch ledger prior to next physical audit cycle.',
      requiresHumanApproval: true,
    }
  );

  return {
    summary:
      params.mode === 'qa' && params.question
        ? `Executive answer for "${params.question}": NUTRIVA Foods has recorded ₹${fin.totalRevenue.toLocaleString('en-IN')} in invoiced revenue, ₹${fin.cashReceived.toLocaleString('en-IN')} cash received (${fin.collectionRatePct ?? 0}% collection), ₹${(fin.netProfit ?? 0).toLocaleString('en-IN')} net profit, and ₹${payload.computed.totalInventoryValueAtCost.toLocaleString('en-IN')} inventory at cost, with ${lowRms.length} low raw materials and ${expiring.length} near-expiry/expired batches needing action.`
        : `NUTRIVA Foods shows ₹${fin.totalRevenue.toLocaleString('en-IN')} invoiced revenue with ₹${fin.cashReceived.toLocaleString('en-IN')} collected (${fin.collectionRatePct ?? 0}%), gross margin ${fin.grossMarginPct ?? 0}%, and net profit ₹${(fin.netProfit ?? 0).toLocaleString('en-IN')}. Top priorities are collecting ₹${fin.accountsReceivable.toLocaleString('en-IN')} in receivables, replenishing ${lowRms.length} low raw materials, and clearing ${expiring.length} expiring/expired FEFO lots.`,
    metricsDisclaimer:
      'Computed directly from your active NUTRIVA Foods ERP dataset (Sep–Dec 2026) with inventory valued strictly at recorded cost and invoiced revenue separated from cash received. Configure GEMINI_API_KEY on the server to enable generative Gemini commentary.',
    insights,
    generatedAt: new Date().toISOString(),
    dataScope: `NUTRIVA Foods Live Workspace Snapshot (as of ${payload.todayIso})`,
    modelUsed: 'Deterministic ERP Analytics Engine (Server Gemini Optional)',
  };
}

export async function handleStandaloneApiRequest<T = BootstrapPayload>(
  url: string,
  options?: {
    method?: string;
    body?: unknown;
    portal?: 'Owner Portal' | 'Employee Portal';
    actor?: string;
  }
): Promise<T> {
  const method = (options?.method ?? 'GET').toUpperCase();
  const body = (options?.body ?? {}) as Record<string, unknown>;
  const portal = options?.portal ?? 'Owner Portal';
  const actor = (options?.actor || (portal === 'Owner Portal' ? 'Owner Evaluator' : 'Employee Evaluator')).slice(0, 64);
  const pathname = url.split('?')[0];
  const state = loadState();

  // GET /api/bootstrap
  if (method === 'GET' && pathname === '/api/bootstrap') {
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/employees
  if (method === 'POST' && pathname === '/api/employees') {
    const fullName = String(body.fullName ?? '').trim();
    const roleTitle = String(body.roleTitle ?? '').trim();
    const department = body.department as StandaloneErpState['employees'][number]['department'];
    const email = String(body.email ?? '').trim();
    const salary = Number(body.monthlySalary);
    if (!fullName || !roleTitle || !department || !email) {
      throw new Error('Full name, role title, department, and email are required.');
    }
    if (!Number.isFinite(salary) || salary <= 0) {
      throw new Error('Monthly salary must be a positive number.');
    }
    const id = `emp-${Date.now()}`;
    const code = `NV-${101 + state.employees.length}`;
    state.employees.push({
      id,
      employeeCode: code,
      fullName,
      roleTitle,
      department,
      email,
      phone: String(body.phone || '+91 XXXXX XXXXX').trim(),
      shift: (body.shift as StandaloneErpState['employees'][number]['shift']) || 'General (09:00-17:30)',
      joiningDate: state.todayIso,
      monthlySalary: salary,
      status: 'Active',
      managerName: String(body.managerName || 'Vikram Deshmukh').trim(),
      emergencyContact: String(body.emergencyContact || '+91 XXXXX XXXXX').trim(),
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'EMPLOYEE_CREATED', 'employee', id, `Added live employee ${code} — ${fullName} (${department}).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/attendance/checkin
  if (method === 'POST' && pathname === '/api/attendance/checkin') {
    const employeeId = String(body.employeeId ?? '');
    if (!employeeId) throw new Error('Employee ID is required.');
    const emp = state.employees.find((e) => e.id === employeeId);
    if (!emp) throw new Error('Employee not found.');

    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const existing = state.attendance.find((a) => a.employeeId === employeeId && a.date === state.todayIso);
    if (existing?.checkIn) {
      throw new Error(`Already checked in today at ${existing.checkIn}.`);
    }
    const id = existing?.id ?? `att-${Date.now()}`;
    if (existing) {
      existing.checkIn = hhmm;
      existing.status = 'Present';
      existing.notes = String(body.notes || 'Checked in via portal');
      existing.isDemo = false;
    } else {
      state.attendance.unshift({
        id,
        employeeId,
        employeeName: emp.fullName,
        department: emp.department,
        date: state.todayIso,
        checkIn: hhmm,
        checkOut: null,
        hoursWorked: 0,
        status: 'Present',
        notes: String(body.notes || 'Checked in via portal'),
        isDemo: false,
      });
    }
    appendAudit(state, emp.fullName, portal, 'ATTENDANCE_CHECK_IN', 'attendance', id, `${emp.fullName} checked in at ${hhmm} on ${state.todayIso}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/attendance/checkout
  if (method === 'POST' && pathname === '/api/attendance/checkout') {
    const employeeId = String(body.employeeId ?? '');
    if (!employeeId) throw new Error('Employee ID is required.');
    const existing = state.attendance.find((a) => a.employeeId === employeeId && a.date === state.todayIso);
    if (!existing || !existing.checkIn) {
      throw new Error('Cannot check out before checking in today.');
    }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const [inH, inM] = existing.checkIn.split(':').map(Number);
    const diffHrs = Math.max(0.5, Math.round((now.getHours() + now.getMinutes() / 60 - (inH + inM / 60)) * 10) / 10);
    existing.checkOut = hhmm;
    existing.hoursWorked = diffHrs > 0 ? diffHrs : 8.0;
    existing.isDemo = false;
    appendAudit(state, actor, portal, 'ATTENDANCE_CHECK_OUT', 'attendance', existing.id, `Checked out at ${hhmm} (${existing.hoursWorked} hrs).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/tasks
  if (method === 'POST' && pathname === '/api/tasks') {
    const title = String(body.title ?? '').trim();
    const assignedToId = String(body.assignedToId ?? '');
    const dueDate = String(body.dueDate ?? '');
    if (!title || !assignedToId || !dueDate) {
      throw new Error('Task title, assignee, and due date are required.');
    }
    const emp = state.employees.find((e) => e.id === assignedToId);
    const id = `tsk-${Date.now()}`;
    state.tasks.unshift({
      id,
      title,
      description: String(body.description ?? '').trim(),
      assignedToId,
      assignedToName: emp?.fullName ?? '',
      department: (body.department as StandaloneErpState['tasks'][number]['department']) || 'Production',
      dueDate,
      priority: (body.priority as StandaloneErpState['tasks'][number]['priority']) || 'medium',
      status: 'Pending',
      progressPct: 0,
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'TASK_CREATED', 'task', id, `Assigned task "${title}" (Due ${dueDate}).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/tasks/:id
  const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(pathname);
  if (method === 'PATCH' && taskMatch) {
    const task = state.tasks.find((t) => t.id === taskMatch[1]);
    if (!task) throw new Error('Task not found.');
    const reqStatus = body.status as StandaloneErpState['tasks'][number]['status'] | undefined;
    const nextProgress = Math.max(0, Math.min(100, Number(body.progressPct ?? (reqStatus === 'Completed' ? 100 : 50))));
    const nextStatus = reqStatus || (nextProgress === 100 ? 'Completed' : 'In Progress');
    task.status = nextStatus;
    task.progressPct = nextProgress;
    appendAudit(state, actor, portal, 'TASK_UPDATED', 'task', task.id, `Task "${task.title}" updated to ${nextStatus} (${nextProgress}%).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/leaves
  if (method === 'POST' && pathname === '/api/leaves') {
    const employeeId = String(body.employeeId ?? '');
    const leaveType = body.leaveType as StandaloneErpState['leaveRequests'][number]['leaveType'];
    const startDate = String(body.startDate ?? '');
    const endDate = String(body.endDate ?? '');
    const reason = String(body.reason ?? '').trim();
    if (!employeeId || !leaveType || !startDate || !endDate || !reason) {
      throw new Error('Employee, leave type, start/end dates, and reason are required.');
    }
    if (endDate < startDate) {
      throw new Error('End date cannot be earlier than start date.');
    }
    const emp = state.employees.find((e) => e.id === employeeId);
    const days = daysBetweenIso(startDate, endDate) + 1;
    const id = `lv-${Date.now()}`;
    state.leaveRequests.unshift({
      id,
      employeeId,
      employeeName: emp?.fullName ?? '',
      department: emp?.department,
      leaveType,
      startDate,
      endDate,
      days,
      reason,
      status: 'Pending',
      appliedAt: state.todayIso,
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'LEAVE_APPLIED', 'leave_request', id, `Applied for ${days} day(s) ${leaveType} (${startDate} to ${endDate}).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/leaves/:id
  const leaveMatch = /^\/api\/leaves\/([^/]+)$/.exec(pathname);
  if (method === 'PATCH' && leaveMatch) {
    const status = body.status;
    if (status !== 'Approved' && status !== 'Rejected') {
      throw new Error('Status must be Approved or Rejected.');
    }
    const lv = state.leaveRequests.find((l) => l.id === leaveMatch[1]);
    if (!lv) throw new Error('Leave request not found.');
    lv.status = status;
    appendAudit(state, actor, portal, 'LEAVE_DECISION', 'leave_request', lv.id, `Leave request marked ${status}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/announcements
  if (method === 'POST' && pathname === '/api/announcements') {
    const title = String(body.title ?? '').trim();
    const msg = String(body.body ?? '').trim();
    if (!title || !msg) throw new Error('Announcement title and message are required.');
    const id = `ann-${Date.now()}`;
    state.announcements.unshift({
      id,
      title,
      body: msg,
      department: (body.department as StandaloneErpState['announcements'][number]['department']) || 'All Departments',
      publishedDate: state.todayIso,
      author: actor,
      priority: (body.priority as 'Important' | 'General') || 'General',
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'ANNOUNCEMENT_POSTED', 'announcement', id, `Published "${title}".`);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/raw-materials/:id/adjust
  const rmAdjustMatch = /^\/api\/raw-materials\/([^/]+)\/adjust$/.exec(pathname);
  if (method === 'POST' && rmAdjustMatch) {
    const delta = Number(body.quantityDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      throw new Error('Quantity adjustment must be a non-zero number.');
    }
    const rm = state.rawMaterials.find((r) => r.id === rmAdjustMatch[1]);
    if (!rm) throw new Error('Raw material not found.');
    const nextStock = Math.round((rm.currentStock + delta) * 100) / 100;
    if (nextStock < 0) {
      throw new Error(`Negative stock blocked: ${rm.name} only has ${rm.currentStock} ${rm.unit} in stock.`);
    }
    rm.currentStock = nextStock;
    rm.physicalAuditStock = nextStock;
    rm.lastRestocked = state.todayIso;
    state.stockMovements.unshift({
      id: `mov-${Date.now()}`,
      itemType: 'raw_material',
      itemId: rm.id,
      itemName: rm.name,
      movementType: body.mode === 'reconcile' ? 'Audit Adjustment' : 'Purchase GRN',
      quantityDelta: delta,
      unitCost: rm.unitCost,
      referenceCode: String(body.reason || `ADJ-${rm.code}`),
      createdAt: new Date().toISOString(),
      performedBy: actor,
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'RAW_MATERIAL_ADJUSTED', 'raw_material', rm.id, `${rm.name}: ${delta > 0 ? '+' : ''}${delta} ${rm.unit} (New stock: ${nextStock}).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/skus/:id/reconcile
  const skuRecMatch = /^\/api\/skus\/([^/]+)\/reconcile$/.exec(pathname);
  if (method === 'POST' && skuRecMatch) {
    const sku = state.skus.find((s) => s.id === skuRecMatch[1]);
    if (!sku) throw new Error('SKU not found.');
    const delta = sku.physicalAuditStock - sku.currentStock;
    if (delta !== 0) {
      sku.currentStock = sku.physicalAuditStock;
      state.stockMovements.unshift({
        id: `mov-${Date.now()}`,
        itemType: 'finished_sku',
        itemId: sku.id,
        itemName: sku.skuCode,
        movementType: 'Audit Adjustment',
        quantityDelta: delta,
        unitCost: sku.manufacturingCost,
        referenceCode: `AUDIT-${sku.skuCode}`,
        createdAt: new Date().toISOString(),
        performedBy: actor,
        isDemo: false,
      });
      appendAudit(state, actor, portal, 'SKU_AUDIT_RECONCILED', 'product_sku', sku.id, `Reconciled ${sku.skuCode} to physical count ${sku.physicalAuditStock} (delta ${delta}).`);
      syncStandaloneNotifications(state);
      persistState(state);
    }
    return buildPayload(state) as unknown as T;
  }

  // POST /api/work-orders
  if (method === 'POST' && pathname === '/api/work-orders') {
    const skuId = String(body.skuId ?? '');
    const qty = Number(body.plannedQty);
    if (!skuId || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Valid SKU and positive planned quantity are required.');
    }
    const sku = state.skus.find((s) => s.id === skuId);
    if (!sku) throw new Error('Selected SKU not found.');
    const batchWeightKg = (qty * sku.packWeightGrams) / 1000;
    const bomRows = state.bomItems.filter((b) => b.productId === sku.productId).map((b) => {
      const rm = state.rawMaterials.find((r) => r.id === b.rawMaterialId)!;
      return {
        rawMaterialId: b.rawMaterialId,
        rawMaterialName: rm.name,
        qtyPer100Kg: b.qtyPer100Kg,
        availableQty: rm.currentStock,
        unit: rm.unit,
      };
    });
    const bomCheck = checkBomAvailability(bomRows, batchWeightKg);
    const shortageNote = bomCheck.ok
      ? null
      : `Shortage detected for ${batchWeightKg.toFixed(1)} kg run: ${bomCheck.shortages.map((s) => `${s.rawMaterialName} short by ${s.shortfallQty} ${s.unit}`).join('; ')}`;
    const id = `wo-${Date.now()}`;
    const orderNumber = `WO-2026-${401 + state.workOrders.length}`;
    state.workOrders.unshift({
      id,
      orderNumber,
      skuId,
      skuCode: sku.skuCode,
      productName: sku.productName,
      packSizeLabel: sku.packSizeLabel,
      plannedQty: qty,
      producedQty: 0,
      wastageQty: 0,
      wastagePct: 0,
      stage: bomCheck.ok ? 'Planned' : 'Delayed',
      scheduledStart: state.todayIso,
      scheduledEnd: String(body.scheduledEnd || '2026-12-12'),
      supervisorName: String(body.supervisorName || 'Priya Kulkarni'),
      materialShortageNote: shortageNote,
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'WORK_ORDER_CREATED', 'work_order', id, `Scheduled ${orderNumber} for ${qty} packs of ${sku.productName}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/work-orders/:id/complete
  const woCompleteMatch = /^\/api\/work-orders\/([^/]+)\/complete$/.exec(pathname);
  if (method === 'POST' && woCompleteMatch) {
    const wo = state.workOrders.find((w) => w.id === woCompleteMatch[1]);
    if (!wo) throw new Error('Work order not found.');
    if (wo.stage === 'Completed') throw new Error('Work order is already completed.');
    const sku = state.skus.find((s) => s.id === wo.skuId);
    const prod = state.finishedProducts.find((p) => p.id === sku?.productId);
    if (!sku || !prod) throw new Error('Associated SKU or product not found.');

    const finalProduced = Number(body.producedQty ?? wo.plannedQty);
    const finalWastage = Math.max(0, Number(body.wastageQty ?? Math.round(wo.plannedQty * 0.02)));
    if (!Number.isFinite(finalProduced) || finalProduced <= 0) {
      throw new Error('Produced quantity must be positive.');
    }

    const totalWeightKg = ((finalProduced + finalWastage) * sku.packWeightGrams) / 1000;
    const bomRows = state.bomItems.filter((b) => b.productId === prod.id).map((b) => {
      const rm = state.rawMaterials.find((r) => r.id === b.rawMaterialId)!;
      return {
        rawMaterialId: b.rawMaterialId,
        rawMaterialName: rm.name,
        qtyPer100Kg: b.qtyPer100Kg,
        availableQty: rm.currentStock,
        unit: rm.unit,
      };
    });
    const bomCheck = checkBomAvailability(bomRows, totalWeightKg);
    if (!bomCheck.ok) {
      throw new Error(
        `Cannot complete production (negative raw material stock prevented): ${bomCheck.shortages
          .map((s) => `${s.rawMaterialName} needs ${s.requiredQty} ${s.unit}, only ${s.availableQty} ${s.unit} available`)
          .join('; ')}.`
      );
    }

    const wastagePct = Math.round((finalWastage / (finalProduced + finalWastage)) * 1000) / 10;
    const expiryDateObj = new Date(state.todayIso + 'T00:00:00Z');
    expiryDateObj.setUTCDate(expiryDateObj.getUTCDate() + prod.shelfLifeDays);
    const expiryIso = expiryDateObj.toISOString().slice(0, 10);

    for (const reqRow of bomCheck.requirements) {
      const rm = state.rawMaterials.find((r) => r.id === reqRow.rawMaterialId)!;
      rm.currentStock = Math.max(0, Math.round((rm.currentStock - reqRow.requiredQty) * 100) / 100);
      rm.physicalAuditStock = rm.currentStock;
      state.stockMovements.unshift({
        id: `mov-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        itemType: 'raw_material',
        itemId: rm.id,
        itemName: rm.name,
        movementType: 'Production Issue',
        quantityDelta: -reqRow.requiredQty,
        unitCost: rm.unitCost,
        referenceCode: wo.orderNumber,
        createdAt: new Date().toISOString(),
        performedBy: actor,
        isDemo: false,
      });
    }

    const batchId = `bat-${Date.now()}`;
    const batchCode = `B26-${wo.orderNumber.slice(-3)}-${Math.floor(10 + Math.random() * 89)}`;
    state.batches.push({
      id: batchId,
      batchCode,
      skuId: sku.id,
      skuCode: sku.skuCode,
      productName: prod.name,
      packSizeLabel: sku.packSizeLabel,
      workOrderId: wo.id,
      manufactureDate: state.todayIso,
      expiryDate: expiryIso,
      initialQty: finalProduced,
      availableQty: finalProduced,
      unitCost: sku.manufacturingCost,
      qcStatus: 'Approved',
      warehouseZone: 'FG Zone A (Fresh)',
      isDemo: false,
    });
    state.batches.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    sku.currentStock += finalProduced;
    sku.physicalAuditStock += finalProduced;

    state.stockMovements.unshift({
      id: `mov-${Date.now()}-fg`,
      itemType: 'finished_sku',
      itemId: sku.id,
      itemName: `${prod.name} (${sku.skuCode})`,
      movementType: 'Production Output',
      quantityDelta: finalProduced,
      unitCost: sku.manufacturingCost,
      referenceCode: wo.orderNumber,
      createdAt: new Date().toISOString(),
      performedBy: actor,
      isDemo: false,
    });

    wo.stage = 'Completed';
    wo.producedQty = finalProduced;
    wo.wastageQty = finalWastage;
    wo.wastagePct = wastagePct;
    wo.materialShortageNote = null;

    appendAudit(
      state,
      actor,
      portal,
      'WORK_ORDER_COMPLETED',
      'work_order',
      wo.id,
      `Completed ${wo.orderNumber}: produced ${finalProduced} packs (wastage ${wastagePct}%), deducted BOM materials, created batch ${batchCode} (Exp ${expiryIso}).`
    );
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/quality-inspections
  if (method === 'POST' && pathname === '/api/quality-inspections') {
    const batchId = String(body.batchId ?? '');
    const result = body.result as 'Approved' | 'Hold' | 'Rejected';
    if (!batchId || !result) throw new Error('Batch and inspection result are required.');
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch) throw new Error('Batch not found.');
    const id = `qc-${Date.now()}`;
    const code = `QC-2026-${301 + state.qualityInspections.length}`;
    state.qualityInspections.unshift({
      id,
      inspectionCode: code,
      batchId,
      batchCode: batch.batchCode,
      productName: batch.productName,
      inspectedBy: String(body.inspectedBy || 'Meera Joshi'),
      inspectionDate: state.todayIso,
      moisturePct: Number(body.moisturePct ?? 2.0),
      crispnessScore: Number(body.crispnessScore ?? 90),
      packagingSealOk: Boolean(body.packagingSealOk),
      hygienePass: Boolean(body.hygienePass),
      wastagePct: Number(body.wastagePct ?? 2.1),
      result,
      remarks: String(body.remarks || 'Standard lab inspection logged.').trim(),
      isDemo: false,
    });
    batch.qcStatus = result === 'Approved' ? 'Approved' : result === 'Rejected' ? 'Rejected' : 'Quarantined';
    appendAudit(state, actor, portal, 'QC_INSPECTION_LOGGED', 'quality_inspection', id, `${code} on batch ${batch.batchCode}: ${result}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/batches/:id/quarantine
  const batchMatch = /^\/api\/batches\/([^/]+)\/quarantine$/.exec(pathname);
  if (method === 'PATCH' && batchMatch) {
    const qcStatus = body.qcStatus as ProductBatch['qcStatus'];
    if (!['Approved', 'Quarantined', 'Rejected'].includes(qcStatus)) {
      throw new Error('Invalid QC status.');
    }
    const batch = state.batches.find((b) => b.id === batchMatch[1]);
    if (!batch) throw new Error('Batch not found.');
    batch.qcStatus = qcStatus;
    appendAudit(state, actor, portal, 'BATCH_STATUS_UPDATED', 'product_batch', batch.id, `Updated batch QC status to ${qcStatus}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/customers
  if (method === 'POST' && pathname === '/api/customers') {
    const name = String(body.name ?? '').trim();
    const city = String(body.city ?? '').trim();
    const contactPerson = String(body.contactPerson ?? '').trim();
    if (!name || !city || !contactPerson) {
      throw new Error('Customer name, city, and contact person are required.');
    }
    const id = `cust-${Date.now()}`;
    const code = `CUST-${String(state.customers.length + 1).padStart(2, '0')}`;
    state.customers.push({
      id,
      customerCode: code,
      name,
      segment: (body.segment as StandaloneErpState['customers'][number]['segment']) || 'Regional Distributor',
      city,
      contactPerson,
      phone: String(body.phone || '+91 XXXXX XXXXX'),
      email: String(body.email || 'buyer@example.com'),
      creditLimit: Number(body.creditLimit || 350000),
      outstandingBalance: 0,
      lastOrderDate: state.todayIso,
      isDemo: false,
    });
    state.customers.sort((a, b) => a.name.localeCompare(b.name));
    appendAudit(state, actor, portal, 'CUSTOMER_CREATED', 'customer', id, `Added customer ${code} — ${name} (${city}).`);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/sales-orders
  if (method === 'POST' && pathname === '/api/sales-orders') {
    const customerId = String(body.customerId ?? '');
    const skuId = String(body.skuId ?? '');
    const qty = Number(body.quantity);
    if (!customerId || !skuId || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Customer, finished SKU, and positive quantity are required.');
    }
    const sku = state.skus.find((s) => s.id === skuId);
    if (!sku) throw new Error('Selected SKU not found.');
    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) throw new Error('Selected customer not found.');

    const skuBatches = state.batches.filter((b) => b.skuId === skuId);
    const fefo = allocateFefoBatches(skuBatches, qty, state.todayIso);
    if (!fefo.ok) {
      throw new Error(fefo.error || 'Insufficient FEFO stock.');
    }

    const totalRevenue = Math.round(qty * sku.sellingPrice * 100) / 100;
    const totalCogs = Math.round(qty * sku.manufacturingCost * 100) / 100;
    const orderId = `so-${Date.now()}`;
    const orderNumber = `SO-2026-${1205 + state.salesOrders.length}`;
    const allocatedLabel = fefo.allocations.map((a) => `${a.batchCode} (${a.allocatedQty})`).join(', ');

    for (const alloc of fefo.allocations) {
      const b = state.batches.find((x) => x.id === alloc.batchId);
      if (b) b.availableQty = Math.max(0, b.availableQty - alloc.allocatedQty);
    }

    sku.currentStock = Math.max(0, sku.currentStock - qty);
    sku.physicalAuditStock = Math.max(0, sku.physicalAuditStock - qty);
    sku.lastSoldDate = state.todayIso;

    customer.outstandingBalance = Math.round((customer.outstandingBalance + totalRevenue) * 100) / 100;
    customer.lastOrderDate = state.todayIso;

    const newOrder: SalesOrder = {
      id: orderId,
      orderNumber,
      customerId,
      customerName: customer.name,
      customerCity: customer.city,
      orderDate: state.todayIso,
      dueDate: '2026-12-24',
      deliveryDate: null,
      status: 'Dispatched',
      totalRevenue,
      totalCogs,
      cashReceived: 0,
      paymentStatus: 'Unpaid',
      dispatchVehicle: String(body.dispatchVehicle || 'MH-12-XX-XXXX'),
      routeZone: String(body.routeZone || customer.city),
      items: [
        {
          id: `soi-${Date.now()}`,
          orderId,
          skuId,
          skuCode: sku.skuCode,
          productName: sku.productName,
          packSizeLabel: sku.packSizeLabel,
          quantity: qty,
          unitPrice: sku.sellingPrice,
          unitCost: sku.manufacturingCost,
          allocatedBatchCode: allocatedLabel,
        },
      ],
      isDemo: false,
    };
    state.salesOrders.unshift(newOrder);

    state.stockMovements.unshift({
      id: `mov-${Date.now()}`,
      itemType: 'finished_sku',
      itemId: sku.id,
      itemName: `${sku.productName} (${sku.skuCode})`,
      movementType: 'Sales Dispatch',
      quantityDelta: -qty,
      unitCost: sku.manufacturingCost,
      referenceCode: orderNumber,
      createdAt: new Date().toISOString(),
      performedBy: actor,
      isDemo: false,
    });

    state.dispatches.unshift({
      id: `dsp-${Date.now()}`,
      dispatchCode: `DSP-${orderNumber.slice(-4)}`,
      salesOrderId: orderId,
      orderNumber,
      customerName: customer.name,
      route: String(body.routeZone || customer.city),
      vehicleNumber: String(body.dispatchVehicle || 'MH-12-XX-XXXX'),
      driverName: 'Ramesh Yadav',
      warehouseZone: 'Dispatch Bay 1',
      scheduledDate: state.todayIso,
      status: 'In Transit',
      isDemo: false,
    });

    appendAudit(
      state,
      actor,
      portal,
      'SALES_ORDER_DISPATCHED',
      'sales_order',
      orderId,
      `Created & dispatched ${orderNumber} for ${customer.name} (${qty} × ${sku.skuCode}, FEFO: ${allocatedLabel}, Revenue ₹${totalRevenue}).`
    );
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/sales-orders/:id/payment
  const soPayMatch = /^\/api\/sales-orders\/([^/]+)\/payment$/.exec(pathname);
  if (method === 'POST' && soPayMatch) {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }
    const order = state.salesOrders.find((o) => o.id === soPayMatch[1]);
    if (!order) throw new Error('Order not found.');
    const remaining = Math.round((order.totalRevenue - order.cashReceived) * 100) / 100;
    if (amount > remaining + 0.01) {
      throw new Error(`Payment exceeds remaining balance of ₹${remaining.toLocaleString('en-IN')}.`);
    }
    order.cashReceived = Math.round((order.cashReceived + amount) * 100) / 100;
    order.paymentStatus =
      order.cashReceived >= order.totalRevenue - 0.01
        ? 'Paid'
        : order.dueDate < state.todayIso
          ? 'Overdue'
          : 'Partial';
    const customer = state.customers.find((c) => c.id === order.customerId);
    if (customer) {
      customer.outstandingBalance = Math.max(0, Math.round((customer.outstandingBalance - amount) * 100) / 100);
    }
    appendAudit(state, actor, portal, 'PAYMENT_RECEIVED', 'sales_order', order.id, `Recorded ₹${amount.toLocaleString('en-IN')} cash received on ${order.orderNumber} (Status: ${order.paymentStatus}).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/sales-orders/:id/return
  const soRetMatch = /^\/api\/sales-orders\/([^/]+)\/return$/.exec(pathname);
  if (method === 'POST' && soRetMatch) {
    const order = state.salesOrders.find((o) => o.id === soRetMatch[1]);
    if (!order) throw new Error('Order not found.');
    if (order.status === 'Returned' || order.status === 'Cancelled') {
      throw new Error('Order is already returned or cancelled.');
    }
    order.status = 'Returned';
    const balanceReduction = Math.max(0, order.totalRevenue - order.cashReceived);
    const customer = state.customers.find((c) => c.id === order.customerId);
    if (customer) {
      customer.outstandingBalance = Math.max(0, Math.round((customer.outstandingBalance - balanceReduction) * 100) / 100);
    }
    for (const item of order.items) {
      state.batches.push({
        id: `bat-ret-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        batchCode: `RET-${order.orderNumber.slice(-4)}`,
        skuId: item.skuId,
        skuCode: item.skuCode,
        productName: item.productName,
        packSizeLabel: item.packSizeLabel,
        workOrderId: null,
        manufactureDate: state.todayIso,
        expiryDate: '2027-02-28',
        initialQty: item.quantity,
        availableQty: item.quantity,
        unitCost: item.unitCost,
        qcStatus: 'Quarantined',
        warehouseZone: 'Returns QC Hold',
        isDemo: false,
      });
      state.stockMovements.unshift({
        id: `mov-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        itemType: 'finished_sku',
        itemId: item.skuId,
        itemName: item.productName || item.skuId,
        movementType: 'Customer Return',
        quantityDelta: item.quantity,
        unitCost: item.unitCost,
        referenceCode: order.orderNumber,
        createdAt: new Date().toISOString(),
        performedBy: actor,
        isDemo: false,
      });
    }
    appendAudit(state, actor, portal, 'SALES_ORDER_RETURNED', 'sales_order', order.id, `Processed customer return on ${order.orderNumber}; stock routed to Returns QC Hold.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/purchase-orders
  if (method === 'POST' && pathname === '/api/purchase-orders') {
    const supplierId = String(body.supplierId ?? '');
    const rawMaterialId = String(body.rawMaterialId ?? '');
    const qty = Number(body.quantity);
    if (!supplierId || !rawMaterialId || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Supplier, raw material, and positive quantity are required.');
    }
    const rm = state.rawMaterials.find((r) => r.id === rawMaterialId);
    const sup = state.suppliers.find((s) => s.id === supplierId);
    if (!rm) throw new Error('Raw material not found.');
    const id = `po-${Date.now()}`;
    const poNum = `PO-2026-${801 + state.purchaseOrders.length}`;
    const total = Math.round(qty * rm.unitCost * 100) / 100;
    state.purchaseOrders.unshift({
      id,
      poNumber: poNum,
      supplierId,
      supplierName: sup?.name ?? '',
      rawMaterialId,
      rawMaterialName: rm.name,
      quantity: qty,
      unit: rm.unit,
      unitCost: rm.unitCost,
      totalAmount: total,
      orderDate: state.todayIso,
      expectedDate: String(body.expectedDate || '2026-12-14'),
      status: 'Ordered',
      paymentStatus: 'Pending',
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'PO_CREATED', 'purchase_order', id, `Raised ${poNum} for ${qty} ${rm.unit} of ${rm.name} (₹${total}).`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/purchase-orders/:id/receive
  const poRecMatch = /^\/api\/purchase-orders\/([^/]+)\/receive$/.exec(pathname);
  if (method === 'POST' && poRecMatch) {
    const po = state.purchaseOrders.find((p) => p.id === poRecMatch[1]);
    if (!po) throw new Error('Purchase order not found.');
    if (po.status === 'Received') throw new Error('PO already received.');
    po.status = 'Received';
    const rm = state.rawMaterials.find((r) => r.id === po.rawMaterialId);
    if (rm) {
      rm.currentStock = Math.round((rm.currentStock + po.quantity) * 100) / 100;
      rm.physicalAuditStock = Math.round((rm.physicalAuditStock + po.quantity) * 100) / 100;
      rm.lastRestocked = state.todayIso;
    }
    const sup = state.suppliers.find((s) => s.id === po.supplierId);
    if (sup) {
      sup.payableBalance = Math.round((sup.payableBalance + po.totalAmount) * 100) / 100;
    }
    state.stockMovements.unshift({
      id: `mov-${Date.now()}`,
      itemType: 'raw_material',
      itemId: po.rawMaterialId,
      itemName: rm?.name ?? po.rawMaterialName ?? po.rawMaterialId,
      movementType: 'Purchase GRN',
      quantityDelta: po.quantity,
      unitCost: po.unitCost,
      referenceCode: po.poNumber,
      createdAt: new Date().toISOString(),
      performedBy: actor,
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'PO_GRN_RECEIVED', 'purchase_order', po.id, `Received ${po.quantity} ${po.unit} via ${po.poNumber}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/purchase-orders/:id/pay
  const poPayMatch = /^\/api\/purchase-orders\/([^/]+)\/pay$/.exec(pathname);
  if (method === 'POST' && poPayMatch) {
    const po = state.purchaseOrders.find((p) => p.id === poPayMatch[1]);
    if (!po) throw new Error('PO not found.');
    if (po.paymentStatus === 'Paid') throw new Error('PO already paid.');
    po.paymentStatus = 'Paid';
    const sup = state.suppliers.find((s) => s.id === po.supplierId);
    if (sup) {
      sup.payableBalance = Math.max(0, Math.round((sup.payableBalance - po.totalAmount) * 100) / 100);
    }
    appendAudit(state, actor, portal, 'SUPPLIER_PAID', 'purchase_order', po.id, `Settled supplier payment of ₹${po.totalAmount} for ${po.poNumber}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/expenses
  if (method === 'POST' && pathname === '/api/expenses') {
    const department = body.department as StandaloneErpState['expenses'][number]['department'];
    const category = body.category as StandaloneErpState['expenses'][number]['category'];
    const description = String(body.description ?? '').trim();
    const amt = Number(body.amount);
    if (!department || !category || !description || !Number.isFinite(amt) || amt <= 0) {
      throw new Error('Department, category, description, and positive amount are required.');
    }
    const id = `exp-${Date.now()}`;
    const code = `EXP-2612-${String(state.expenses.length + 1).padStart(2, '0')}`;
    state.expenses.unshift({
      id,
      expenseCode: code,
      date: state.todayIso,
      department,
      category,
      description,
      amount: amt,
      paymentStatus: (body.paymentStatus as 'Paid' | 'Pending') || 'Paid',
      isDemo: false,
    });
    appendAudit(state, actor, portal, 'EXPENSE_LOGGED', 'expense', id, `Logged ${code} (₹${amt}) under ${department}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/dispatches/:id
  const dspMatch = /^\/api\/dispatches\/([^/]+)$/.exec(pathname);
  if (method === 'PATCH' && dspMatch) {
    const status = body.status as StandaloneErpState['dispatches'][number]['status'];
    if (!['Scheduled', 'Loading', 'In Transit', 'Delivered', 'Delayed'].includes(status)) {
      throw new Error('Invalid dispatch status.');
    }
    const d = state.dispatches.find((x) => x.id === dspMatch[1]);
    if (!d) throw new Error('Dispatch not found.');
    d.status = status;
    const so = state.salesOrders.find((o) => o.id === d.salesOrderId);
    if (so) {
      if (status === 'Delivered') {
        so.status = 'Delivered';
        so.deliveryDate = state.todayIso;
      } else if (status === 'Delayed') {
        so.status = 'Delayed';
      }
    }
    appendAudit(state, actor, portal, 'DISPATCH_UPDATED', 'warehouse_dispatch', d.id, `${d.dispatchCode} updated to ${status}.`);
    syncStandaloneNotifications(state);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/workflows/:id/toggle
  const wfToggleMatch = /^\/api\/workflows\/([^/]+)\/toggle$/.exec(pathname);
  if (method === 'PATCH' && wfToggleMatch) {
    const rule = state.workflowRules.find((r) => r.id === wfToggleMatch[1]);
    if (!rule) throw new Error('Rule not found.');
    rule.enabled = !rule.enabled;
    appendAudit(state, actor, portal, 'WORKFLOW_TOGGLED', 'workflow_rule', rule.id, `${rule.name} ${rule.enabled ? 'enabled' : 'paused'}.`);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/workflows/run
  if (method === 'POST' && pathname === '/api/workflows/run') {
    const now = new Date().toISOString();
    for (const rule of state.workflowRules) {
      if (rule.enabled) {
        rule.lastTriggeredAt = now;
        rule.executionsCount += 1;
      }
    }
    syncStandaloneNotifications(state);
    appendAudit(state, actor, portal, 'WORKFLOW_ENGINE_EXECUTED', 'workflow_rule', 'all', 'Executed all enabled deterministic business rules and refreshed notifications.');
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/notifications/:id
  const ntfMatch = /^\/api\/notifications\/([^/]+)$/.exec(pathname);
  if (method === 'PATCH' && ntfMatch) {
    const status = body.status as StandaloneErpState['notifications'][number]['status'];
    if (!['unread', 'read', 'dismissed', 'resolved'].includes(status)) {
      throw new Error('Invalid notification status.');
    }
    const ntf = state.notifications.find((n) => n.id === ntfMatch[1]);
    if (ntf) ntf.status = status;
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // PATCH /api/settings/thresholds
  if (method === 'PATCH' && pathname === '/api/settings/thresholds') {
    const current = state.settings.thresholds;
    const next: NotificationThresholds = {
      expiryWarningDays: Math.max(1, Number(body.expiryWarningDays ?? current.expiryWarningDays)),
      unsoldAgeDays: Math.max(7, Number(body.unsoldAgeDays ?? current.unsoldAgeDays)),
      wastageThresholdPct: Math.max(0.5, Number(body.wastageThresholdPct ?? current.wastageThresholdPct)),
      lateCheckinCutoff: String(body.lateCheckinCutoff ?? current.lateCheckinCutoff),
      unusualExpenseMultiplier: Math.max(1.2, Number(body.unusualExpenseMultiplier ?? current.unusualExpenseMultiplier)),
      overduePaymentGraceDays: Math.max(0, Number(body.overduePaymentGraceDays ?? current.overduePaymentGraceDays)),
    };
    state.settings.thresholds = next;
    syncStandaloneNotifications(state);
    appendAudit(state, actor, portal, 'THRESHOLDS_UPDATED', 'company_settings', '1', `Updated alert thresholds: expiry ${next.expiryWarningDays}d, wastage ${next.wastageThresholdPct}%, unsold ${next.unsoldAgeDays}d.`);
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/settings/reset-demo
  if (method === 'POST' && pathname === '/api/settings/reset-demo') {
    const fresh = createInitialStandaloneState();
    appendAudit(fresh, actor, portal, 'DEMO_DATA_RESET', 'database', 'nutriva_foods_browser_store', 'Reset demonstration dataset to clean initial state.');
    persistState(fresh);
    return buildPayload(fresh) as unknown as T;
  }

  // POST /api/brand/logo
  if (method === 'POST' && pathname === '/api/brand/logo') {
    const dataUrl = body.dataUrl;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      throw new Error('Please supply a valid image file (PNG, JPG, WebP, or SVG).');
    }
    state.settings.officialLogoUrl = dataUrl;
    state.settings.officialLogoUploadedAt = new Date().toISOString();
    appendAudit(state, actor, portal, 'OFFICIAL_LOGO_UPLOADED', 'company_settings', '1', 'Uploaded official NUTRIVA Foods logo in workspace.');
    persistState(state);
    return buildPayload(state) as unknown as T;
  }

  // POST /api/brand/packaging/generate
  if (method === 'POST' && pathname === '/api/brand/packaging/generate') {
    const logoUrl = state.settings.officialLogoUrl;
    if (!logoUrl) {
      throw new Error('Official NUTRIVA Foods logo must be uploaded first before generating original product packaging images.');
    }
    const productId = body.productId ? String(body.productId) : null;
    const forceRegenerate = Boolean(body.forceRegenerate);
    const targets = productId ? state.finishedProducts.filter((p) => p.id === productId) : state.finishedProducts;
    if (targets.length === 0) throw new Error('Finished product not found.');

    const now = new Date().toISOString();
    let generatedCount = 0;
    for (const prod of targets) {
      if (prod.packagingImageUrl && !forceRegenerate) continue;
      const skus = state.skus.filter((s) => s.productId === prod.id);
      prod.packagingImageUrl = buildPackagingSvgDataUri({ ...prod, skus }, logoUrl);
      prod.packagingGeneratedAt = now;
      generatedCount++;
    }
    appendAudit(state, actor, portal, 'PACKAGING_IMAGES_GENERATED', 'finished_products', productId || 'all-20', `Generated ${generatedCount} original packaging asset(s) using the official NUTRIVA Foods logo.`);
    persistState(state);
    return { ...buildPayload(state), generatedCount } as unknown as T;
  }

  // POST /api/ai/analyze
  if (method === 'POST' && pathname === '/api/ai/analyze') {
    const mode = body.mode as 'performance' | 'forecast' | 'inventory_production' | 'risks' | 'qa' | 'what_if';
    const allowedModes = ['performance', 'forecast', 'inventory_production', 'risks', 'qa', 'what_if'];
    if (!allowedModes.includes(mode)) throw new Error('Invalid AI analysis mode.');
    if (mode === 'qa' && (!body.question || String(body.question).trim().length < 3)) {
      throw new Error('Please enter a specific business question.');
    }
    appendAudit(state, actor, portal, 'AI_BI_QUERY', 'ai_bi', mode, `Executed Business Intelligence (${mode}).`);
    persistState(state);
    return buildDeterministicBiFallback({
      mode,
      question: body.question ? String(body.question) : undefined,
      whatIfScenario: body.whatIfScenario as Record<string, unknown> | undefined,
    }) as unknown as T;
  }

  throw new Error(`Unsupported endpoint (${method} ${pathname}).`);
}

export { STANDALONE_TODAY_ISO };
