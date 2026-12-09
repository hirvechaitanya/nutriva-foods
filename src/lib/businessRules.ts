import type {
  AttendanceRecord,
  DepartmentBudget,
  Employee,
  FinancialExpense,
  LeaveRequest,
  NotificationItem,
  NotificationThresholds,
  ProductBatch,
  ProductSku,
  PurchaseOrder,
  QualityInspection,
  RawMaterial,
  SalesOrder,
  Supplier,
  TaskRecord,
  WorkOrder,
} from '../types/erp';

export interface InventoryValuationItem {
  id: string;
  name: string;
  quantity: number;
  unitCost: number;
  valueAtCost: number;
}

export interface InventoryValuationSummary {
  totalValueAtCost: number;
  itemCount: number;
  items: InventoryValuationItem[];
  methodology: string;
}

/**
 * Calculates inventory valuation strictly using recorded cost (never selling price).
 */
export function calculateInventoryValueAtCost(
  records: Array<{ id: string; name: string; quantity: number; unitCost: number }>
): InventoryValuationSummary {
  const items: InventoryValuationItem[] = [];
  let totalValueAtCost = 0;

  for (const r of records) {
    const qty = Number.isFinite(r.quantity) && r.quantity > 0 ? r.quantity : 0;
    const cost = Number.isFinite(r.unitCost) && r.unitCost >= 0 ? r.unitCost : 0;
    const valueAtCost = Math.round(qty * cost * 100) / 100;
    totalValueAtCost += valueAtCost;
    items.push({
      id: r.id,
      name: r.name,
      quantity: qty,
      unitCost: cost,
      valueAtCost,
    });
  }

  return {
    totalValueAtCost: Math.round(totalValueAtCost * 100) / 100,
    itemCount: items.length,
    items,
    methodology: 'Valued strictly at recorded unit acquisition/manufacturing cost (Quantity × Recorded Unit Cost), never selling price.',
  };
}

export interface FinancialSummaryResult {
  totalRevenue: number;
  cashReceived: number;
  accountsReceivable: number;
  collectionRatePct: number | null;
  totalCogs: number | null;
  totalOperatingExpenses: number | null;
  grossProfit: number | null;
  netProfit: number | null;
  grossMarginPct: number | null;
  netMarginPct: number | null;
  profitAvailable: boolean;
  profitLimitationNote: string | null;
}

/**
 * Computes financial KPIs distinguishing invoiced revenue from actual cash received,
 * and computes profit ONLY when required COGS and operating expense inputs are available.
 */
export function calculateFinancialSummary(
  orders: Array<Pick<SalesOrder, 'status' | 'totalRevenue' | 'totalCogs' | 'cashReceived'>>,
  expenses: Array<Pick<FinancialExpense, 'amount'>> | null
): FinancialSummaryResult {
  const validOrders = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned');

  const totalRevenue = Math.round(
    validOrders.reduce((acc, o) => acc + (Number.isFinite(o.totalRevenue) ? o.totalRevenue : 0), 0) * 100
  ) / 100;

  const cashReceived = Math.round(
    validOrders.reduce((acc, o) => acc + (Number.isFinite(o.cashReceived) ? o.cashReceived : 0), 0) * 100
  ) / 100;

  const accountsReceivable = Math.max(0, Math.round((totalRevenue - cashReceived) * 100) / 100);
  const collectionRatePct =
    totalRevenue > 0 ? Math.round((cashReceived / totalRevenue) * 1000) / 10 : null;

  const hasValidCogs =
    validOrders.length > 0 &&
    validOrders.every((o) => typeof o.totalCogs === 'number' && Number.isFinite(o.totalCogs) && o.totalCogs > 0);
  const hasExpenses = Array.isArray(expenses) && expenses.length > 0;

  if (!hasValidCogs || !hasExpenses) {
    const reasons: string[] = [];
    if (!hasValidCogs) reasons.push('complete COGS records for invoiced orders');
    if (!hasExpenses) reasons.push('recorded operating expense entries');
    return {
      totalRevenue,
      cashReceived,
      accountsReceivable,
      collectionRatePct,
      totalCogs: hasValidCogs
        ? Math.round(validOrders.reduce((a, o) => a + o.totalCogs, 0) * 100) / 100
        : null,
      totalOperatingExpenses: hasExpenses
        ? Math.round(expenses.reduce((a, e) => a + e.amount, 0) * 100) / 100
        : null,
      grossProfit: null,
      netProfit: null,
      grossMarginPct: null,
      netMarginPct: null,
      profitAvailable: false,
      profitLimitationNote: `Profit metrics unavailable: missing ${reasons.join(' and ')}.`,
    };
  }

  const totalCogs = Math.round(validOrders.reduce((a, o) => a + o.totalCogs, 0) * 100) / 100;
  const totalOperatingExpenses = Math.round(expenses.reduce((a, e) => a + e.amount, 0) * 100) / 100;
  const grossProfit = Math.round((totalRevenue - totalCogs) * 100) / 100;
  const netProfit = Math.round((grossProfit - totalOperatingExpenses) * 100) / 100;
  const grossMarginPct = totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : null;
  const netMarginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : null;

  return {
    totalRevenue,
    cashReceived,
    accountsReceivable,
    collectionRatePct,
    totalCogs,
    totalOperatingExpenses,
    grossProfit,
    netProfit,
    grossMarginPct,
    netMarginPct,
    profitAvailable: true,
    profitLimitationNote: null,
  };
}

export interface FefoAllocation {
  batchId: string;
  batchCode: string;
  expiryDate: string;
  allocatedQty: number;
  unitCost: number;
}

export interface FefoAllocationResult {
  ok: boolean;
  allocations: FefoAllocation[];
  totalAvailable: number;
  error?: string;
}

/**
 * Allocates finished-goods batches strictly using FEFO (First-Expired, First-Out).
 * Rejects expired, quarantined, or unapproved batches and prevents negative stock.
 */
export function allocateFefoBatches(
  batches: Array<Pick<ProductBatch, 'id' | 'batchCode' | 'expiryDate' | 'availableQty' | 'unitCost' | 'qcStatus'>>,
  requestedQty: number,
  todayIso: string
): FefoAllocationResult {
  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    return {
      ok: false,
      allocations: [],
      totalAvailable: 0,
      error: 'Requested dispatch quantity must be greater than zero.',
    };
  }

  const eligible = batches
    .filter((b) => b.qcStatus === 'Approved' && b.availableQty > 0 && b.expiryDate >= todayIso)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const totalAvailable = eligible.reduce((sum, b) => sum + b.availableQty, 0);

  if (totalAvailable < requestedQty) {
    return {
      ok: false,
      allocations: [],
      totalAvailable,
      error: `Insufficient QC-approved, non-expired FEFO stock. Requested ${requestedQty} units, but only ${totalAvailable} units available.`,
    };
  }

  let remaining = requestedQty;
  const allocations: FefoAllocation[] = [];

  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(batch.availableQty, remaining);
    allocations.push({
      batchId: batch.id,
      batchCode: batch.batchCode,
      expiryDate: batch.expiryDate,
      allocatedQty: take,
      unitCost: batch.unitCost,
    });
    remaining -= take;
  }

  return {
    ok: true,
    allocations,
    totalAvailable,
  };
}

export interface BomShortage {
  rawMaterialId: string;
  rawMaterialName: string;
  requiredQty: number;
  availableQty: number;
  shortfallQty: number;
  unit: string;
}

export function checkBomAvailability(
  bomRows: Array<{ rawMaterialId: string; rawMaterialName: string; qtyPer100Kg: number; availableQty: number; unit: string }>,
  batchWeightKg: number
): { ok: boolean; requirements: Array<{ rawMaterialId: string; rawMaterialName: string; requiredQty: number; unit: string }>; shortages: BomShortage[] } {
  if (!Number.isFinite(batchWeightKg) || batchWeightKg <= 0) {
    return { ok: false, requirements: [], shortages: [] };
  }

  const factor = batchWeightKg / 100;
  const requirements: Array<{ rawMaterialId: string; rawMaterialName: string; requiredQty: number; unit: string }> = [];
  const shortages: BomShortage[] = [];

  for (const row of bomRows) {
    const requiredQty = Math.round(row.qtyPer100Kg * factor * 100) / 100;
    requirements.push({
      rawMaterialId: row.rawMaterialId,
      rawMaterialName: row.rawMaterialName,
      requiredQty,
      unit: row.unit,
    });

    if (row.availableQty < requiredQty) {
      shortages.push({
        rawMaterialId: row.rawMaterialId,
        rawMaterialName: row.rawMaterialName,
        requiredQty,
        availableQty: row.availableQty,
        shortfallQty: Math.round((requiredQty - row.availableQty) * 100) / 100,
        unit: row.unit,
      });
    }
  }

  return {
    ok: shortages.length === 0,
    requirements,
    shortages,
  };
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = new Date(fromIso.slice(0, 10) + 'T00:00:00Z').getTime();
  const to = new Date(toIso.slice(0, 10) + 'T00:00:00Z').getTime();
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}

export interface RuleEngineInput {
  todayIso: string;
  thresholds: NotificationThresholds;
  rawMaterials: RawMaterial[];
  skus: ProductSku[];
  batches: ProductBatch[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  tasks: TaskRecord[];
  leaveRequests: LeaveRequest[];
  workOrders: WorkOrder[];
  inspections: QualityInspection[];
  salesOrders: SalesOrder[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  expenses: FinancialExpense[];
  budgets: DepartmentBudget[];
}

export type CandidateAlert = Omit<NotificationItem, 'id' | 'status'>;

/**
 * Deterministic rule-based notification engine (zero AI dependency).
 * Produces unique ruleKey per condition to prevent duplicate unresolved alerts.
 */
export function evaluateNotificationRules(input: RuleEngineInput): CandidateAlert[] {
  const alerts: CandidateAlert[] = [];
  const { todayIso, thresholds } = input;

  // 1. Low or unavailable raw material & finished SKU inventory
  for (const rm of input.rawMaterials) {
    if (rm.currentStock <= 0) {
      alerts.push({
        ruleKey: `rm-oos:${rm.id}`,
        category: 'Inventory',
        title: `Out of Stock: ${rm.name}`,
        description: `${rm.name} (${rm.code}) has 0 ${rm.unit} remaining against a minimum threshold of ${rm.minStock} ${rm.unit}.`,
        relatedRecordType: 'raw_material',
        relatedRecordId: rm.id,
        relatedRecordLabel: `${rm.code} · ${rm.name}`,
        date: todayIso,
        priority: 'critical',
        recommendedAction: `Raise an urgent purchase order with ${rm.supplierName || 'primary supplier'} immediately.`,
        targetPortal: 'owner',
      });
    } else if (rm.currentStock <= rm.minStock) {
      alerts.push({
        ruleKey: `rm-low:${rm.id}`,
        category: 'Inventory',
        title: `Low Raw Material Stock: ${rm.name}`,
        description: `Current stock is ${rm.currentStock} ${rm.unit}, at or below minimum threshold (${rm.minStock} ${rm.unit}).`,
        relatedRecordType: 'raw_material',
        relatedRecordId: rm.id,
        relatedRecordLabel: `${rm.code} · ${rm.name}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: `Schedule replenishment PO for at least ${Math.ceil(rm.minStock * 2 - rm.currentStock)} ${rm.unit}.`,
        targetPortal: 'owner',
      });
    }

    // 4. Raw material stock discrepancy
    const diff = Math.round((rm.physicalAuditStock - rm.currentStock) * 100) / 100;
    if (Math.abs(diff) > 0.01) {
      alerts.push({
        ruleKey: `rm-discrepancy:${rm.id}`,
        category: 'Stock Discrepancy',
        title: `Audit Discrepancy: ${rm.name}`,
        description: `System shows ${rm.currentStock} ${rm.unit} vs physical audit count ${rm.physicalAuditStock} ${rm.unit} (variance ${diff > 0 ? '+' : ''}${diff} ${rm.unit}).`,
        relatedRecordType: 'raw_material',
        relatedRecordId: rm.id,
        relatedRecordLabel: `${rm.code} · ${rm.name}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Verify storage zone weighbridge logs and post an approved audit adjustment.',
        targetPortal: 'owner',
      });
    }
  }

  for (const sku of input.skus) {
    if (sku.currentStock <= sku.minStock) {
      alerts.push({
        ruleKey: `sku-low:${sku.id}`,
        category: 'Inventory',
        title: sku.currentStock <= 0 ? `Finished SKU Out of Stock: ${sku.skuCode}` : `Low Finished Goods: ${sku.skuCode}`,
        description: `${sku.productName ?? sku.skuCode} (${sku.packSizeLabel}) has ${sku.currentStock} packs vs minimum ${sku.minStock} packs.`,
        relatedRecordType: 'product_sku',
        relatedRecordId: sku.id,
        relatedRecordLabel: `${sku.skuCode} · ${sku.productName ?? ''} ${sku.packSizeLabel}`,
        date: todayIso,
        priority: sku.currentStock <= 0 ? 'critical' : 'high',
        recommendedAction: 'Schedule a production work order to replenish finished SKU stock.',
        targetPortal: 'owner',
      });
    }

    // 3. Old unsold inventory
    const daysSinceSale = daysBetweenIso(sku.lastSoldDate, todayIso);
    if (daysSinceSale >= thresholds.unsoldAgeDays && sku.currentStock > 0) {
      alerts.push({
        ruleKey: `sku-unsold:${sku.id}`,
        category: 'Slow-Moving Inventory',
        title: `Old Unsold Inventory: ${sku.skuCode}`,
        description: `${sku.productName ?? sku.skuCode} (${sku.packSizeLabel}) has ${sku.currentStock} packs unsold for ${daysSinceSale} days (threshold: ${thresholds.unsoldAgeDays} days).`,
        relatedRecordType: 'product_sku',
        relatedRecordId: sku.id,
        relatedRecordLabel: `${sku.skuCode} · ${sku.packSizeLabel}`,
        date: todayIso,
        priority: 'medium',
        recommendedAction: 'Offer distributor trade promotion or bundle clearance before FEFO shelf-life compresses.',
        targetPortal: 'owner',
      });
    }

    // 4b. Finished SKU discrepancy
    if (sku.physicalAuditStock !== sku.currentStock) {
      const diff = sku.physicalAuditStock - sku.currentStock;
      alerts.push({
        ruleKey: `sku-discrepancy:${sku.id}`,
        category: 'Stock Discrepancy',
        title: `Finished SKU Count Variance: ${sku.skuCode}`,
        description: `Recorded stock ${sku.currentStock} packs differs from warehouse audit ${sku.physicalAuditStock} packs (variance ${diff > 0 ? '+' : ''}${diff}).`,
        relatedRecordType: 'product_sku',
        relatedRecordId: sku.id,
        relatedRecordLabel: `${sku.skuCode} · ${sku.productName ?? ''}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Reconcile dispatch gate passes and carton counts in Inventory & Warehouse.',
        targetPortal: 'owner',
      });
    }
  }

  // 2. Expiring soon and expired batches
  for (const batch of input.batches) {
    if (batch.availableQty <= 0) continue;
    const daysToExpiry = daysBetweenIso(todayIso, batch.expiryDate);
    if (daysToExpiry < 0) {
      alerts.push({
        ruleKey: `batch-expired:${batch.id}`,
        category: 'Batch & Expiry',
        title: `Expired Batch in Stock: ${batch.batchCode}`,
        description: `Batch ${batch.batchCode} (${batch.productName ?? batch.skuCode}) expired on ${batch.expiryDate} with ${batch.availableQty} packs still recorded.`,
        relatedRecordType: 'product_batch',
        relatedRecordId: batch.id,
        relatedRecordLabel: `${batch.batchCode} · Exp ${batch.expiryDate}`,
        date: todayIso,
        priority: 'critical',
        recommendedAction: 'Block dispatch immediately, move batch to Quarantine, and record FSSAI disposal.',
        targetPortal: 'owner',
      });
    } else if (daysToExpiry <= thresholds.expiryWarningDays) {
      alerts.push({
        ruleKey: `batch-expiring:${batch.id}`,
        category: 'Batch & Expiry',
        title: `Batch Expiring in ${daysToExpiry} Days: ${batch.batchCode}`,
        description: `Batch ${batch.batchCode} (${batch.productName ?? batch.skuCode}, ${batch.availableQty} packs) expires on ${batch.expiryDate}.`,
        relatedRecordType: 'product_batch',
        relatedRecordId: batch.id,
        relatedRecordLabel: `${batch.batchCode} · Exp ${batch.expiryDate}`,
        date: todayIso,
        priority: daysToExpiry <= 7 ? 'critical' : 'high',
        recommendedAction: 'Prioritize under FEFO dispatch queue for Pune regional distributor orders.',
        targetPortal: 'owner',
      });
    }
  }

  // 5. Employee attendance patterns & missing check-ins
  const todayAttByEmp = new Map(
    input.attendance.filter((a) => a.date === todayIso).map((a) => [a.employeeId, a])
  );
  for (const emp of input.employees.filter((e) => e.status === 'Active')) {
    const todayRec = todayAttByEmp.get(emp.id);
    if (!todayRec || (!todayRec.checkIn && todayRec.status !== 'On Leave')) {
      alerts.push({
        ruleKey: `att-missing:${emp.id}:${todayIso}`,
        category: 'Attendance',
        title: `Missing Check-In: ${emp.fullName}`,
        description: `${emp.fullName} (${emp.department}) has no recorded check-in for ${todayIso} (${emp.shift}).`,
        relatedRecordType: 'employee',
        relatedRecordId: emp.id,
        relatedRecordLabel: `${emp.employeeCode} · ${emp.fullName}`,
        date: todayIso,
        priority: 'medium',
        recommendedAction: 'Confirm shift attendance with department supervisor or log approved leave.',
        targetPortal: 'both',
        targetEmployeeId: emp.id,
      });
    }

    const lateCount = input.attendance.filter((a) => a.employeeId === emp.id && a.status === 'Late').length;
    if (lateCount >= 3) {
      alerts.push({
        ruleKey: `att-pattern-late:${emp.id}`,
        category: 'Attendance',
        title: `Repeated Late Arrivals: ${emp.fullName}`,
        description: `${emp.fullName} (${emp.department}) recorded ${lateCount} late check-ins in the current attendance cycle.`,
        relatedRecordType: 'employee',
        relatedRecordId: emp.id,
        relatedRecordLabel: `${emp.employeeCode} · ${emp.fullName}`,
        date: todayIso,
        priority: 'medium',
        recommendedAction: 'Review shift alignment and hold a brief HR check-in.',
        targetPortal: 'owner',
      });
    }
  }

  // 6. Overdue tasks & pending leave requests
  for (const task of input.tasks) {
    if (task.status !== 'Completed' && task.dueDate < todayIso) {
      alerts.push({
        ruleKey: `task-overdue:${task.id}`,
        category: 'Tasks & HR',
        title: `Overdue Task: ${task.title}`,
        description: `Assigned to ${task.assignedToName || task.assignedToId} (${task.department}); due ${task.dueDate}, currently ${task.progressPct}% complete.`,
        relatedRecordType: 'task',
        relatedRecordId: task.id,
        relatedRecordLabel: `${task.title} · Due ${task.dueDate}`,
        date: todayIso,
        priority: task.priority === 'critical' ? 'critical' : 'high',
        recommendedAction: 'Reassign support or confirm revised completion timeline with assignee.',
        targetPortal: 'both',
        targetEmployeeId: task.assignedToId,
      });
    }
  }

  for (const leave of input.leaveRequests) {
    if (leave.status === 'Pending') {
      alerts.push({
        ruleKey: `leave-pending:${leave.id}`,
        category: 'Tasks & HR',
        title: `Pending Leave Approval: ${leave.employeeName || leave.employeeId}`,
        description: `${leave.leaveType} for ${leave.days} day(s) (${leave.startDate} to ${leave.endDate}) awaiting review.`,
        relatedRecordType: 'leave_request',
        relatedRecordId: leave.id,
        relatedRecordLabel: `${leave.employeeName || leave.employeeId} · ${leave.startDate}`,
        date: todayIso,
        priority: 'medium',
        recommendedAction: 'Approve or decline request in HR & Attendance so shift rosters stay covered.',
        targetPortal: 'owner',
      });
    }
  }

  // 7. Production delays & material shortages
  for (const wo of input.workOrders) {
    if (wo.stage === 'Delayed' || (wo.stage !== 'Completed' && wo.scheduledEnd < todayIso)) {
      alerts.push({
        ruleKey: `wo-delayed:${wo.id}`,
        category: 'Production',
        title: `Production Delay: ${wo.orderNumber}`,
        description: `${wo.productName ?? wo.skuCode} (${wo.plannedQty} packs) missed scheduled completion ${wo.scheduledEnd}. Current stage: ${wo.stage}.`,
        relatedRecordType: 'work_order',
        relatedRecordId: wo.id,
        relatedRecordLabel: `${wo.orderNumber} · ${wo.productName ?? ''}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Review line throughput with Production supervisor and update customer delivery ETAs.',
        targetPortal: 'owner',
      });
    }
    if (wo.materialShortageNote && wo.stage !== 'Completed') {
      alerts.push({
        ruleKey: `wo-shortage:${wo.id}`,
        category: 'Production',
        title: `Material Shortage Blocking ${wo.orderNumber}`,
        description: wo.materialShortageNote,
        relatedRecordType: 'work_order',
        relatedRecordId: wo.id,
        relatedRecordLabel: `${wo.orderNumber} · ${wo.skuCode ?? ''}`,
        date: todayIso,
        priority: 'critical',
        recommendedAction: 'Expedite raw material transfer or emergency procurement before line idle time increases.',
        targetPortal: 'owner',
      });
    }
  }

  // 8. Quality failures & excessive wastage
  for (const qc of input.inspections) {
    if (qc.result === 'Rejected' || qc.result === 'Hold') {
      alerts.push({
        ruleKey: `qc-fail:${qc.id}`,
        category: 'Quality Control',
        title: `Quality ${qc.result}: ${qc.inspectionCode}`,
        description: `Batch ${qc.batchCode ?? qc.batchId} (${qc.productName ?? ''}) flagged ${qc.result}: ${qc.remarks}`,
        relatedRecordType: 'quality_inspection',
        relatedRecordId: qc.id,
        relatedRecordLabel: `${qc.inspectionCode} · ${qc.batchCode ?? ''}`,
        date: qc.inspectionDate,
        priority: qc.result === 'Rejected' ? 'critical' : 'high',
        recommendedAction: 'Keep batch quarantined, inspect fryer/oven calibration, and document CAPA.',
        targetPortal: 'owner',
      });
    }
    if (qc.wastagePct > thresholds.wastageThresholdPct) {
      alerts.push({
        ruleKey: `qc-wastage:${qc.id}`,
        category: 'Quality Control',
        title: `Excessive Production Wastage (${qc.wastagePct}%)`,
        description: `Inspection ${qc.inspectionCode} on batch ${qc.batchCode ?? qc.batchId} exceeded allowable wastage threshold of ${thresholds.wastageThresholdPct}%.`,
        relatedRecordType: 'quality_inspection',
        relatedRecordId: qc.id,
        relatedRecordLabel: `${qc.inspectionCode} · ${qc.wastagePct}% wastage`,
        date: qc.inspectionDate,
        priority: 'high',
        recommendedAction: 'Audit slicing/packaging film seal waste on the assigned production shift.',
        targetPortal: 'owner',
      });
    }
  }

  // 9. Pending orders & delayed deliveries + 10a. Overdue customer payments
  for (const order of input.salesOrders) {
    if (order.status === 'Delayed') {
      alerts.push({
        ruleKey: `order-delayed:${order.id}`,
        category: 'Sales & Delivery',
        title: `Delayed Delivery: ${order.orderNumber}`,
        description: `Order for ${order.customerName ?? order.customerId} (${order.routeZone}) is delayed past planned schedule.`,
        relatedRecordType: 'sales_order',
        relatedRecordId: order.id,
        relatedRecordLabel: `${order.orderNumber} · ${order.customerName ?? ''}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Coordinate Pune plant dispatch vehicle and notify distributor buyer.',
        targetPortal: 'owner',
      });
    } else if (order.status === 'Pending' && daysBetweenIso(order.orderDate, todayIso) >= 2) {
      alerts.push({
        ruleKey: `order-pending:${order.id}`,
        category: 'Sales & Delivery',
        title: `Pending Order Aging: ${order.orderNumber}`,
        description: `Order ${order.orderNumber} for ${order.customerName ?? order.customerId} has remained Pending since ${order.orderDate}.`,
        relatedRecordType: 'sales_order',
        relatedRecordId: order.id,
        relatedRecordLabel: `${order.orderNumber} · ₹${order.totalRevenue.toLocaleString('en-IN')}`,
        date: todayIso,
        priority: 'medium',
        recommendedAction: 'Confirm FEFO batch allocation and schedule packing.',
        targetPortal: 'owner',
      });
    }

    const balanceDue = Math.round((order.totalRevenue - order.cashReceived) * 100) / 100;
    if (
      order.status !== 'Cancelled' &&
      order.status !== 'Returned' &&
      balanceDue > 0 &&
      daysBetweenIso(order.dueDate, todayIso) > thresholds.overduePaymentGraceDays
    ) {
      alerts.push({
        ruleKey: `ar-overdue:${order.id}`,
        category: 'Finance & Payments',
        title: `Overdue Customer Payment: ${order.orderNumber}`,
        description: `${order.customerName ?? order.customerId} owes ₹${balanceDue.toLocaleString('en-IN')} past due date ${order.dueDate}.`,
        relatedRecordType: 'sales_order',
        relatedRecordId: order.id,
        relatedRecordLabel: `${order.orderNumber} · Due ${order.dueDate}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Send formal payment reminder and review credit limit before next dispatch.',
        targetPortal: 'owner',
      });
    }
  }

  // 10b. Overdue supplier payments
  for (const po of input.purchaseOrders) {
    if (po.paymentStatus === 'Overdue') {
      alerts.push({
        ruleKey: `ap-overdue:${po.id}`,
        category: 'Finance & Payments',
        title: `Overdue Supplier Payment: ${po.poNumber}`,
        description: `Payment of ₹${po.totalAmount.toLocaleString('en-IN')} to ${po.supplierName ?? po.supplierId} for ${po.rawMaterialName ?? po.rawMaterialId} is overdue.`,
        relatedRecordType: 'purchase_order',
        relatedRecordId: po.id,
        relatedRecordLabel: `${po.poNumber} · ${po.supplierName ?? ''}`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Release NEFT/RTGS settlement via Finance & Accounts to protect raw material supply.',
        targetPortal: 'owner',
      });
    }
  }

  // 11. Budget overruns & unusual expenses
  const spendByDept = new Map<string, number>();
  for (const exp of input.expenses) {
    spendByDept.set(exp.department, (spendByDept.get(exp.department) ?? 0) + exp.amount);
  }
  for (const b of input.budgets) {
    const spent = Math.round((spendByDept.get(b.department) ?? 0) * 100) / 100;
    if (spent > b.monthlyBudget) {
      const overPct = Math.round(((spent - b.monthlyBudget) / b.monthlyBudget) * 1000) / 10;
      alerts.push({
        ruleKey: `budget-overrun:${b.department}`,
        category: 'Finance & Budgets',
        title: `Budget Overrun: ${b.department}`,
        description: `Recorded spend ₹${spent.toLocaleString('en-IN')} exceeds monthly budget ₹${b.monthlyBudget.toLocaleString('en-IN')} by ${overPct}%.`,
        relatedRecordType: 'department_budget',
        relatedRecordId: b.department,
        relatedRecordLabel: `${b.department} · +${overPct}% over budget`,
        date: todayIso,
        priority: 'high',
        recommendedAction: 'Review line-item expenses in Financial Management and require owner sign-off for further spend.',
        targetPortal: 'owner',
      });
    }
  }

  const nonPayrollExpenses = input.expenses.filter((e) => e.category !== 'Payroll');
  if (nonPayrollExpenses.length >= 3) {
    const avgExpense =
      nonPayrollExpenses.reduce((s, e) => s + e.amount, 0) / nonPayrollExpenses.length;
    const thresholdAmount = avgExpense * thresholds.unusualExpenseMultiplier;
    for (const exp of nonPayrollExpenses) {
      if (exp.amount > thresholdAmount) {
        alerts.push({
          ruleKey: `expense-unusual:${exp.id}`,
          category: 'Finance & Budgets',
          title: `Unusual Expense Spike: ${exp.expenseCode}`,
          description: `${exp.description} (₹${exp.amount.toLocaleString('en-IN')}) is ${(exp.amount / avgExpense).toFixed(1)}× the operating expense average.`,
          relatedRecordType: 'expense',
          relatedRecordId: exp.id,
          relatedRecordLabel: `${exp.expenseCode} · ₹${exp.amount.toLocaleString('en-IN')}`,
          date: exp.date,
          priority: 'medium',
          recommendedAction: 'Verify vendor invoice and maintenance approval documentation.',
          targetPortal: 'owner',
        });
      }
    }
  }

  // Deduplicate by ruleKey
  const uniqueMap = new Map<string, CandidateAlert>();
  for (const a of alerts) {
    if (!uniqueMap.has(a.ruleKey)) {
      uniqueMap.set(a.ruleKey, a);
    }
  }

  return Array.from(uniqueMap.values());
}
