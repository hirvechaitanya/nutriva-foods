import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  TODAY_ISO,
  db,
  getAllAnnouncements,
  getAllAttendance,
  getAllBatches,
  getAllBomItems,
  getAllBudgets,
  getAllCustomers,
  getAllDispatches,
  getAllEmployees,
  getAllExpenses,
  getAllFinishedProducts,
  getAllLeaveRequests,
  getAllNotifications,
  getAllPayslips,
  getAllPurchaseOrders,
  getAllQualityInspections,
  getAllRawMaterials,
  getAllSalesOrders,
  getAllSkus,
  getAllStockMovements,
  getAllSuppliers,
  getAllTasks,
  getAllWorkOrders,
  getAllWorkflowRules,
  getAuditLogs,
  getCompanySettings,
  logAudit,
  seedDemoDatabase,
  syncNotificationsEngine,
} from './server/db';
import {
  PACKAGING_DIR,
  UPLOADS_DIR,
  generateAndSavePackagingAsset,
  getOfficialLogoDataUri,
  saveOfficialLogoFromDataUrl,
} from './server/packagingGenerator';
import { runAiBusinessIntelligence, type BusinessSnapshotContext } from './server/aiService';
import {
  allocateFefoBatches,
  calculateFinancialSummary,
  calculateInventoryValueAtCost,
  checkBomAvailability,
  daysBetweenIso,
} from './src/lib/businessRules';
import type { NotificationThresholds } from './src/types/erp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

seedDemoDatabase(false);

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '4mb' }));

/**
 * Auth-readiness boundary (Evaluation Mode: Open Access without login barrier).
 * In production, drop in JWT / Firebase Auth verification middleware here to populate req.authContext.
 */
interface AuthContext {
  mode: 'evaluation_open' | 'production_verified';
  actorName: string;
  portal: 'Owner Portal' | 'Employee Portal';
}

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

app.use('/api', (req, _res, next) => {
  const portalHeader = req.header('X-Portal') === 'Employee Portal' ? 'Employee Portal' : 'Owner Portal';
  const actorHeader = (req.header('X-Actor') || (portalHeader === 'Owner Portal' ? 'Owner Evaluator' : 'Employee Evaluator')).slice(0, 64);
  req.authContext = {
    mode: 'evaluation_open',
    actorName: actorHeader,
    portal: portalHeader,
  };
  next();
});

function buildBootstrapPayload() {
  const settings = getCompanySettings();
  const employees = getAllEmployees();
  const attendance = getAllAttendance();
  const tasks = getAllTasks();
  const leaveRequests = getAllLeaveRequests();
  const payslips = getAllPayslips();
  const announcements = getAllAnnouncements();
  const rawMaterials = getAllRawMaterials();
  const finishedProducts = getAllFinishedProducts();
  const skus = getAllSkus();
  const batches = getAllBatches();
  const bomItems = getAllBomItems();
  const workOrders = getAllWorkOrders();
  const qualityInspections = getAllQualityInspections();
  const stockMovements = getAllStockMovements();
  const customers = getAllCustomers();
  const salesOrders = getAllSalesOrders();
  const suppliers = getAllSuppliers();
  const purchaseOrders = getAllPurchaseOrders();
  const expenses = getAllExpenses();
  const budgets = getAllBudgets();
  const dispatches = getAllDispatches();
  const workflowRules = getAllWorkflowRules();
  const notifications = getAllNotifications();
  const auditLogs = getAuditLogs();

  const rawInventoryValuation = calculateInventoryValueAtCost(
    rawMaterials.map((r) => ({ id: r.id, name: r.name, quantity: r.currentStock, unitCost: r.unitCost }))
  );
  const finishedInventoryValuation = calculateInventoryValueAtCost(
    skus.map((s) => ({
      id: s.id,
      name: `${s.productName} (${s.packSizeLabel})`,
      quantity: s.currentStock,
      unitCost: s.manufacturingCost,
    }))
  );
  const financialSummary = calculateFinancialSummary(salesOrders, expenses);

  return {
    todayIso: TODAY_ISO,
    settings,
    employees,
    attendance,
    tasks,
    leaveRequests,
    payslips,
    announcements,
    rawMaterials,
    finishedProducts,
    skus,
    batches,
    bomItems,
    workOrders,
    qualityInspections,
    stockMovements,
    customers,
    salesOrders,
    suppliers,
    purchaseOrders,
    expenses,
    budgets,
    dispatches,
    workflowRules,
    notifications,
    auditLogs,
    computed: {
      rawInventoryValuation,
      finishedInventoryValuation,
      totalInventoryValueAtCost:
        Math.round((rawInventoryValuation.totalValueAtCost + finishedInventoryValuation.totalValueAtCost) * 100) / 100,
      financialSummary,
    },
  };
}

function buildAiSnapshot(): BusinessSnapshotContext {
  const data = buildBootstrapPayload();
  const monthMap = new Map<string, { month: string; revenue: number; cashReceived: number; cogs: number; orders: number }>();
  for (const so of data.salesOrders) {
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
  for (const so of data.salesOrders) {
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
  for (const e of data.expenses) {
    spendByDept.set(e.department, (spendByDept.get(e.department) ?? 0) + e.amount);
  }

  return {
    asOfDate: TODAY_ISO,
    companyName: data.settings.companyName,
    financialSummary: data.computed.financialSummary as unknown as Record<string, unknown>,
    inventoryValuation: {
      rawMaterialValueAtCost: data.computed.rawInventoryValuation.totalValueAtCost,
      finishedGoodsValueAtCost: data.computed.finishedInventoryValuation.totalValueAtCost,
      totalInventoryValueAtCost: data.computed.totalInventoryValueAtCost,
    },
    monthlySalesTrend: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    topProducts: Array.from(prodRev.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10),
    lowStockRawMaterials: data.rawMaterials
      .filter((r) => r.currentStock <= r.minStock * 1.15)
      .map((r) => ({ code: r.code, name: r.name, stock: r.currentStock, minStock: r.minStock, unit: r.unit, unitCost: r.unitCost })),
    lowStockSkus: data.skus
      .filter((s) => s.currentStock <= s.minStock * 1.15)
      .map((s) => ({ skuCode: s.skuCode, product: s.productName, packSize: s.packSizeLabel, stock: s.currentStock, minStock: s.minStock })),
    expiringAndExpiredBatches: data.batches
      .filter((b) => b.availableQty > 0 && daysBetweenIso(TODAY_ISO, b.expiryDate) <= 20)
      .map((b) => ({ batchCode: b.batchCode, product: b.productName, expiryDate: b.expiryDate, qty: b.availableQty, qcStatus: b.qcStatus })),
    productionStatus: data.workOrders.map((w) => ({
      orderNumber: w.orderNumber,
      product: w.productName,
      stage: w.stage,
      plannedQty: w.plannedQty,
      producedQty: w.producedQty,
      wastagePct: w.wastagePct,
      shortageNote: w.materialShortageNote,
    })),
    qualityMetrics: {
      totalInspections: data.qualityInspections.length,
      approved: data.qualityInspections.filter((q) => q.result === 'Approved').length,
      holdOrRejected: data.qualityInspections.filter((q) => q.result !== 'Approved').length,
      avgWastagePct:
        data.qualityInspections.length > 0
          ? Math.round((data.qualityInspections.reduce((s, q) => s + q.wastagePct, 0) / data.qualityInspections.length) * 100) / 100
          : 0,
    },
    hrAndAttendance: {
      totalEmployees: data.employees.length,
      activeEmployees: data.employees.filter((e) => e.status === 'Active').length,
      todayAttendanceLogged: data.attendance.filter((a) => a.date === TODAY_ISO).length,
      pendingLeaves: data.leaveRequests.filter((l) => l.status === 'Pending').length,
      overdueTasks: data.tasks.filter((t) => t.status !== 'Completed' && t.dueDate < TODAY_ISO).length,
    },
    activeAlertCounts: {
      unread: data.notifications.filter((n) => n.status === 'unread').length,
      critical: data.notifications.filter((n) => n.priority === 'critical' && n.status !== 'resolved' && n.status !== 'dismissed').length,
    },
    supplierPerformance: data.suppliers.map((s) => ({
      name: s.name,
      category: s.category,
      onTimeRatePct: s.onTimeRatePct,
      qualityRating: s.qualityRating,
      payableBalance: s.payableBalance,
    })),
    customerReceivables: data.customers
      .filter((c) => c.outstandingBalance > 0)
      .map((c) => ({ name: c.name, city: c.city, outstanding: c.outstandingBalance, creditLimit: c.creditLimit })),
    departmentBudgetsVsSpend: data.budgets.map((b) => ({
      department: b.department,
      monthlyBudget: b.monthlyBudget,
      recordedSpend: spendByDept.get(b.department) ?? 0,
    })),
  };
}

// ==========================================
// BOOTSTRAP & MEDIA ROUTES
// ==========================================

app.get('/api/bootstrap', (_req, res) => {
  try {
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load data.' });
  }
});

app.get('/api/media/logo/:filename', (req, res) => {
  const cleanName = path.basename(req.params.filename);
  const resolved = path.resolve(UPLOADS_DIR, cleanName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Logo not found.' });
  }
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:;");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

app.get('/api/media/packaging/:filename', (req, res) => {
  const cleanName = path.basename(req.params.filename);
  const resolved = path.resolve(PACKAGING_DIR, cleanName);
  if (!resolved.startsWith(PACKAGING_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Packaging image not found.' });
  }
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:;");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

// ==========================================
// HR, EMPLOYEES, ATTENDANCE, TASKS, LEAVES
// ==========================================

app.post('/api/employees', (req, res) => {
  try {
    const { fullName, roleTitle, department, email, phone, shift, monthlySalary, managerName, emergencyContact } = req.body ?? {};
    if (!fullName?.trim() || !roleTitle?.trim() || !department || !email?.trim()) {
      return res.status(400).json({ error: 'Full name, role title, department, and email are required.' });
    }
    const salary = Number(monthlySalary);
    if (!Number.isFinite(salary) || salary <= 0) {
      return res.status(400).json({ error: 'Monthly salary must be a positive number.' });
    }
    const count = (db.prepare('SELECT COUNT(*) as c FROM employees').get() as { c: number }).c;
    const id = `emp-${Date.now()}`;
    const code = `NV-${101 + count}`;

    db.prepare(
      `INSERT INTO employees (id, employee_code, full_name, role_title, department, email, phone, shift, joining_date, monthly_salary, status, manager_name, emergency_contact, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, 0)`
    ).run(
      id,
      code,
      fullName.trim(),
      roleTitle.trim(),
      department,
      email.trim(),
      (phone || '+91 XXXXX XXXXX').trim(),
      shift || 'General (09:00-17:30)',
      TODAY_ISO,
      salary,
      (managerName || 'Vikram Deshmukh').trim(),
      (emergencyContact || '+91 XXXXX XXXXX').trim()
    );

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'EMPLOYEE_CREATED', 'employee', id, `Added live employee ${code} — ${fullName.trim()} (${department}).`);
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add employee.' });
  }
});

app.post('/api/attendance/checkin', (req, res) => {
  try {
    const { employeeId, notes } = req.body ?? {};
    if (!employeeId) return res.status(400).json({ error: 'Employee ID is required.' });
    const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(employeeId) as { full_name: string; shift: string } | undefined;
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });

    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const existing = db.prepare('SELECT * FROM attendance WHERE employee_id = ? AND date = ?').get(employeeId, TODAY_ISO) as { id: string; check_in: string | null } | undefined;

    if (existing?.check_in) {
      return res.status(409).json({ error: `Already checked in today at ${existing.check_in}.` });
    }

    const id = existing?.id ?? `att-${Date.now()}`;
    if (existing) {
      db.prepare(`UPDATE attendance SET check_in = ?, status = 'Present', notes = ?, is_demo = 0 WHERE id = ?`).run(hhmm, notes || 'Checked in via portal', id);
    } else {
      db.prepare(
        `INSERT INTO attendance (id, employee_id, date, check_in, check_out, hours_worked, status, notes, is_demo)
         VALUES (?, ?, ?, ?, NULL, 0, 'Present', ?, 0)`
      ).run(id, employeeId, TODAY_ISO, hhmm, notes || 'Checked in via portal');
    }

    logAudit(emp.full_name, req.authContext!.portal, 'ATTENDANCE_CHECK_IN', 'attendance', id, `${emp.full_name} checked in at ${hhmm} on ${TODAY_ISO}.`);
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Check-in failed.' });
  }
});

app.post('/api/attendance/checkout', (req, res) => {
  try {
    const { employeeId } = req.body ?? {};
    if (!employeeId) return res.status(400).json({ error: 'Employee ID is required.' });
    const existing = db.prepare('SELECT * FROM attendance WHERE employee_id = ? AND date = ?').get(employeeId, TODAY_ISO) as
      | { id: string; check_in: string | null; check_out: string | null }
      | undefined;
    if (!existing || !existing.check_in) {
      return res.status(400).json({ error: 'Cannot check out before checking in today.' });
    }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const [inH, inM] = existing.check_in.split(':').map(Number);
    const diffHrs = Math.max(0.5, Math.round(((now.getHours() + now.getMinutes() / 60) - (inH + inM / 60)) * 10) / 10);

    db.prepare(`UPDATE attendance SET check_out = ?, hours_worked = ?, is_demo = 0 WHERE id = ?`).run(hhmm, diffHrs > 0 ? diffHrs : 8.0, existing.id);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'ATTENDANCE_CHECK_OUT', 'attendance', existing.id, `Checked out at ${hhmm} (${diffHrs} hrs).`);
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Check-out failed.' });
  }
});

app.post('/api/tasks', (req, res) => {
  try {
    const { title, description, assignedToId, department, dueDate, priority } = req.body ?? {};
    if (!title?.trim() || !assignedToId || !dueDate) {
      return res.status(400).json({ error: 'Task title, assignee, and due date are required.' });
    }
    const id = `tsk-${Date.now()}`;
    db.prepare(
      `INSERT INTO tasks (id, title, description, assigned_to_id, department, due_date, priority, status, progress_pct, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', 0, 0)`
    ).run(id, title.trim(), (description || '').trim(), assignedToId, department || 'Production', dueDate, priority || 'medium');

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'TASK_CREATED', 'task', id, `Assigned task "${title.trim()}" (Due ${dueDate}).`);
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create task.' });
  }
});

app.patch('/api/tasks/:id', (req, res) => {
  try {
    const { status, progressPct } = req.body ?? {};
    const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id) as { title: string } | undefined;
    if (!existing) return res.status(404).json({ error: 'Task not found.' });

    const nextProgress = Math.max(0, Math.min(100, Number(progressPct ?? (status === 'Completed' ? 100 : 50))));
    const nextStatus = status || (nextProgress === 100 ? 'Completed' : 'In Progress');
    db.prepare('UPDATE tasks SET status = ?, progress_pct = ? WHERE id = ?').run(nextStatus, nextProgress, req.params.id);

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'TASK_UPDATED', 'task', req.params.id, `Task "${existing.title}" updated to ${nextStatus} (${nextProgress}%).`);
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update task.' });
  }
});

app.post('/api/leaves', (req, res) => {
  try {
    const { employeeId, leaveType, startDate, endDate, reason } = req.body ?? {};
    if (!employeeId || !leaveType || !startDate || !endDate || !reason?.trim()) {
      return res.status(400).json({ error: 'Employee, leave type, start/end dates, and reason are required.' });
    }
    if (endDate < startDate) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
    }
    const days = daysBetweenIso(startDate, endDate) + 1;
    const id = `lv-${Date.now()}`;
    db.prepare(
      `INSERT INTO leave_requests (id, employee_id, leave_type, start_date, end_date, days, reason, status, applied_at, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, 0)`
    ).run(id, employeeId, leaveType, startDate, endDate, days, reason.trim(), TODAY_ISO);

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'LEAVE_APPLIED', 'leave_request', id, `Applied for ${days} day(s) ${leaveType} (${startDate} to ${endDate}).`);
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Leave application failed.' });
  }
});

app.patch('/api/leaves/:id', (req, res) => {
  try {
    const { status } = req.body ?? {};
    if (status !== 'Approved' && status !== 'Rejected') {
      return res.status(400).json({ error: 'Status must be Approved or Rejected.' });
    }
    db.prepare('UPDATE leave_requests SET status = ? WHERE id = ?').run(status, req.params.id);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'LEAVE_DECISION', 'leave_request', req.params.id, `Leave request marked ${status}.`);
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update leave.' });
  }
});

app.post('/api/announcements', (req, res) => {
  try {
    const { title, body, department, priority } = req.body ?? {};
    if (!title?.trim() || !body?.trim()) {
      return res.status(400).json({ error: 'Announcement title and message are required.' });
    }
    const id = `ann-${Date.now()}`;
    db.prepare(
      `INSERT INTO announcements (id, title, body, department, published_date, author, priority, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(id, title.trim(), body.trim(), department || 'All Departments', TODAY_ISO, req.authContext!.actorName, priority || 'General');
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'ANNOUNCEMENT_POSTED', 'announcement', id, `Published "${title.trim()}".`);
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to post announcement.' });
  }
});

// ==========================================
// RAW MATERIALS, FINISHED SKUS, BATCHES, MANUFACTURING, QC
// ==========================================

app.post('/api/raw-materials/:id/adjust', (req, res) => {
  try {
    const { quantityDelta, mode, reason } = req.body ?? {};
    const delta = Number(quantityDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      return res.status(400).json({ error: 'Quantity adjustment must be a non-zero number.' });
    }
    const rm = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(req.params.id) as
      | { id: string; code: string; name: string; current_stock: number; unit_cost: number; unit: string }
      | undefined;
    if (!rm) return res.status(404).json({ error: 'Raw material not found.' });

    const nextStock = Math.round((rm.current_stock + delta) * 100) / 100;
    if (nextStock < 0) {
      return res.status(400).json({ error: `Negative stock blocked: ${rm.name} only has ${rm.current_stock} ${rm.unit} in stock.` });
    }

    const tx = db.transaction(() => {
      db.prepare('UPDATE raw_materials SET current_stock = ?, physical_audit_stock = ?, last_restocked = ? WHERE id = ?').run(
        nextStock,
        nextStock,
        delta > 0 ? TODAY_ISO : rm.id ? TODAY_ISO : TODAY_ISO,
        rm.id
      );
      db.prepare(
        `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
         VALUES (?, 'raw_material', ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      ).run(
        `mov-${Date.now()}`,
        rm.id,
        rm.name,
        mode === 'reconcile' ? 'Audit Adjustment' : 'Purchase GRN',
        delta,
        rm.unit_cost,
        reason || `ADJ-${rm.code}`,
        new Date().toISOString(),
        req.authContext!.actorName
      );
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'RAW_MATERIAL_ADJUSTED', 'raw_material', rm.id, `${rm.name}: ${delta > 0 ? '+' : ''}${delta} ${rm.unit} (New stock: ${nextStock}).`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Adjustment failed.' });
  }
});

app.post('/api/skus/:id/reconcile', (req, res) => {
  try {
    const sku = db.prepare('SELECT * FROM product_skus WHERE id = ?').get(req.params.id) as
      | { id: string; sku_code: string; current_stock: number; physical_audit_stock: number; manufacturing_cost: number }
      | undefined;
    if (!sku) return res.status(404).json({ error: 'SKU not found.' });
    const delta = sku.physical_audit_stock - sku.current_stock;
    if (delta === 0) return res.json(buildBootstrapPayload());

    const tx = db.transaction(() => {
      db.prepare('UPDATE product_skus SET current_stock = ? WHERE id = ?').run(sku.physical_audit_stock, sku.id);
      db.prepare(
        `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
         VALUES (?, 'finished_sku', ?, ?, 'Audit Adjustment', ?, ?, ?, ?, ?, 0)`
      ).run(`mov-${Date.now()}`, sku.id, sku.sku_code, delta, sku.manufacturing_cost, `AUDIT-${sku.sku_code}`, new Date().toISOString(), req.authContext!.actorName);
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'SKU_AUDIT_RECONCILED', 'product_sku', sku.id, `Reconciled ${sku.sku_code} to physical count ${sku.physical_audit_stock} (delta ${delta}).`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Reconciliation failed.' });
  }
});

app.post('/api/work-orders', (req, res) => {
  try {
    const { skuId, plannedQty, scheduledEnd, supervisorName } = req.body ?? {};
    const qty = Number(plannedQty);
    if (!skuId || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Valid SKU and positive planned quantity are required.' });
    }
    const sku = db
      .prepare('SELECT s.*, p.id as prod_id, p.name as prod_name FROM product_skus s JOIN finished_products p ON p.id = s.product_id WHERE s.id = ?')
      .get(skuId) as { id: string; prod_id: string; prod_name: string; pack_weight_grams: number } | undefined;
    if (!sku) return res.status(404).json({ error: 'Selected SKU not found.' });

    const batchWeightKg = (qty * sku.pack_weight_grams) / 1000;
    const bomRows = db
      .prepare(
        `SELECT b.raw_material_id, b.qty_per_100kg, rm.name as rm_name, rm.current_stock, rm.unit
         FROM bom_items b JOIN raw_materials rm ON rm.id = b.raw_material_id
         WHERE b.product_id = ?`
      )
      .all(sku.prod_id) as Array<{ raw_material_id: string; qty_per_100kg: number; rm_name: string; current_stock: number; unit: string }>;

    const bomCheck = checkBomAvailability(
      bomRows.map((b) => ({
        rawMaterialId: b.raw_material_id,
        rawMaterialName: b.rm_name,
        qtyPer100Kg: b.qty_per_100kg,
        availableQty: b.current_stock,
        unit: b.unit,
      })),
      batchWeightKg
    );

    const shortageNote = bomCheck.ok
      ? null
      : `Shortage detected for ${batchWeightKg.toFixed(1)} kg run: ${bomCheck.shortages.map((s) => `${s.rawMaterialName} short by ${s.shortfallQty} ${s.unit}`).join('; ')}`;

    const count = (db.prepare('SELECT COUNT(*) as c FROM work_orders').get() as { c: number }).c;
    const id = `wo-${Date.now()}`;
    const orderNumber = `WO-2026-${401 + count}`;

    db.prepare(
      `INSERT INTO work_orders (id, order_number, sku_id, planned_qty, produced_qty, wastage_qty, wastage_pct, stage, scheduled_start, scheduled_end, supervisor_name, material_shortage_note, is_demo)
       VALUES (?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, ?, 0)`
    ).run(
      id,
      orderNumber,
      skuId,
      qty,
      bomCheck.ok ? 'Planned' : 'Delayed',
      TODAY_ISO,
      scheduledEnd || '2026-12-12',
      supervisorName || 'Priya Kulkarni',
      shortageNote
    );

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'WORK_ORDER_CREATED', 'work_order', id, `Scheduled ${orderNumber} for ${qty} packs of ${sku.prod_name}.`);
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create work order.' });
  }
});

app.post('/api/work-orders/:id/complete', (req, res) => {
  try {
    const { producedQty, wastageQty } = req.body ?? {};
    const wo = db
      .prepare(
        `SELECT w.*, s.product_id, s.sku_code, s.pack_weight_grams, s.manufacturing_cost, p.name as prod_name, p.shelf_life_days, p.category
         FROM work_orders w
         JOIN product_skus s ON s.id = w.sku_id
         JOIN finished_products p ON p.id = s.product_id
         WHERE w.id = ?`
      )
      .get(req.params.id) as
      | {
          id: string;
          order_number: string;
          sku_id: string;
          product_id: string;
          sku_code: string;
          pack_weight_grams: number;
          manufacturing_cost: number;
          prod_name: string;
          shelf_life_days: number;
          category: string;
          planned_qty: number;
          stage: string;
        }
      | undefined;

    if (!wo) return res.status(404).json({ error: 'Work order not found.' });
    if (wo.stage === 'Completed') return res.status(409).json({ error: 'Work order is already completed.' });

    const finalProduced = Number(producedQty ?? wo.planned_qty);
    const finalWastage = Math.max(0, Number(wastageQty ?? Math.round(wo.planned_qty * 0.02)));
    if (!Number.isFinite(finalProduced) || finalProduced <= 0) {
      return res.status(400).json({ error: 'Produced quantity must be positive.' });
    }

    const totalWeightKg = ((finalProduced + finalWastage) * wo.pack_weight_grams) / 1000;
    const bomRows = db
      .prepare(
        `SELECT b.raw_material_id, b.qty_per_100kg, rm.name as rm_name, rm.current_stock, rm.unit, rm.unit_cost
         FROM bom_items b JOIN raw_materials rm ON rm.id = b.raw_material_id
         WHERE b.product_id = ?`
      )
      .all(wo.product_id) as Array<{ raw_material_id: string; qty_per_100kg: number; rm_name: string; current_stock: number; unit: string; unit_cost: number }>;

    const bomCheck = checkBomAvailability(
      bomRows.map((b) => ({
        rawMaterialId: b.raw_material_id,
        rawMaterialName: b.rm_name,
        qtyPer100Kg: b.qty_per_100kg,
        availableQty: b.current_stock,
        unit: b.unit,
      })),
      totalWeightKg
    );

    if (!bomCheck.ok) {
      return res.status(400).json({
        error: `Cannot complete production (negative raw material stock prevented): ${bomCheck.shortages
          .map((s) => `${s.rawMaterialName} needs ${s.requiredQty} ${s.unit}, only ${s.availableQty} ${s.unit} available`)
          .join('; ')}.`,
      });
    }

    const wastagePct = Math.round((finalWastage / (finalProduced + finalWastage)) * 1000) / 10;
    const expiryDateObj = new Date(TODAY_ISO + 'T00:00:00Z');
    expiryDateObj.setUTCDate(expiryDateObj.getUTCDate() + wo.shelf_life_days);
    const expiryIso = expiryDateObj.toISOString().slice(0, 10);

    const tx = db.transaction(() => {
      // 1. Deduct raw materials atomically
      for (const reqRow of bomCheck.requirements) {
        const rmMeta = bomRows.find((b) => b.raw_material_id === reqRow.rawMaterialId)!;
        const nextStock = Math.max(0, Math.round((rmMeta.current_stock - reqRow.requiredQty) * 100) / 100);
        db.prepare('UPDATE raw_materials SET current_stock = ?, physical_audit_stock = ? WHERE id = ?').run(
          nextStock,
          nextStock,
          reqRow.rawMaterialId
        );
        db.prepare(
          `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
           VALUES (?, 'raw_material', ?, ?, 'Production Issue', ?, ?, ?, ?, ?, 0)`
        ).run(
          `mov-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          reqRow.rawMaterialId,
          reqRow.rawMaterialName,
          -reqRow.requiredQty,
          rmMeta.unit_cost,
          wo.order_number,
          new Date().toISOString(),
          req.authContext!.actorName
        );
      }

      // 2. Create finished goods batch (Approved) and update SKU stock
      const batchId = `bat-${Date.now()}`;
      const batchCode = `B26-${wo.order_number.slice(-3)}-${Math.floor(10 + Math.random() * 89)}`;
      db.prepare(
        `INSERT INTO product_batches (id, batch_code, sku_id, work_order_id, manufacture_date, expiry_date, initial_qty, available_qty, unit_cost, qc_status, warehouse_zone, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'FG Zone A (Fresh)', 0)`
      ).run(batchId, batchCode, wo.sku_id, wo.id, TODAY_ISO, expiryIso, finalProduced, finalProduced, wo.manufacturing_cost);

      db.prepare('UPDATE product_skus SET current_stock = current_stock + ?, physical_audit_stock = physical_audit_stock + ? WHERE id = ?').run(
        finalProduced,
        finalProduced,
        wo.sku_id
      );

      db.prepare(
        `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
         VALUES (?, 'finished_sku', ?, ?, 'Production Output', ?, ?, ?, ?, ?, 0)`
      ).run(
        `mov-${Date.now()}-fg`,
        wo.sku_id,
        `${wo.prod_name} (${wo.sku_code})`,
        finalProduced,
        wo.manufacturing_cost,
        wo.order_number,
        new Date().toISOString(),
        req.authContext!.actorName
      );

      // 3. Mark work order complete
      db.prepare(
        `UPDATE work_orders SET stage = 'Completed', produced_qty = ?, wastage_qty = ?, wastage_pct = ?, material_shortage_note = NULL WHERE id = ?`
      ).run(finalProduced, finalWastage, wastagePct, wo.id);

      logAudit(
        req.authContext!.actorName,
        req.authContext!.portal,
        'WORK_ORDER_COMPLETED',
        'work_order',
        wo.id,
        `Completed ${wo.order_number}: produced ${finalProduced} packs (wastage ${wastagePct}%), deducted BOM materials, created batch ${batchCode} (Exp ${expiryIso}).`
      );
    });

    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to complete work order.' });
  }
});

app.post('/api/quality-inspections', (req, res) => {
  try {
    const { batchId, inspectedBy, moisturePct, crispnessScore, packagingSealOk, hygienePass, wastagePct, result, remarks } = req.body ?? {};
    if (!batchId || !result) {
      return res.status(400).json({ error: 'Batch and inspection result are required.' });
    }
    const batch = db.prepare('SELECT id, batch_code FROM product_batches WHERE id = ?').get(batchId) as { id: string; batch_code: string } | undefined;
    if (!batch) return res.status(404).json({ error: 'Batch not found.' });

    const count = (db.prepare('SELECT COUNT(*) as c FROM quality_inspections').get() as { c: number }).c;
    const id = `qc-${Date.now()}`;
    const code = `QC-2026-${301 + count}`;

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO quality_inspections (id, inspection_code, batch_id, inspected_by, inspection_date, moisture_pct, crispness_score, packaging_seal_ok, hygiene_pass, wastage_pct, result, remarks, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      ).run(
        id,
        code,
        batchId,
        inspectedBy || 'Meera Joshi',
        TODAY_ISO,
        Number(moisturePct ?? 2.0),
        Number(crispnessScore ?? 90),
        packagingSealOk ? 1 : 0,
        hygienePass ? 1 : 0,
        Number(wastagePct ?? 2.1),
        result,
        (remarks || 'Standard lab inspection logged.').trim()
      );

      const batchStatus = result === 'Approved' ? 'Approved' : result === 'Rejected' ? 'Rejected' : 'Quarantined';
      db.prepare('UPDATE product_batches SET qc_status = ? WHERE id = ?').run(batchStatus, batchId);
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'QC_INSPECTION_LOGGED', 'quality_inspection', id, `${code} on batch ${batch.batch_code}: ${result}.`);
    });
    tx();
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save inspection.' });
  }
});

app.patch('/api/batches/:id/quarantine', (req, res) => {
  try {
    const { qcStatus } = req.body ?? {};
    if (!['Approved', 'Quarantined', 'Rejected'].includes(qcStatus)) {
      return res.status(400).json({ error: 'Invalid QC status.' });
    }
    db.prepare('UPDATE product_batches SET qc_status = ? WHERE id = ?').run(qcStatus, req.params.id);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'BATCH_STATUS_UPDATED', 'product_batch', req.params.id, `Updated batch QC status to ${qcStatus}.`);
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update batch.' });
  }
});

// ==========================================
// CRM, SALES ORDERS (WITH FEFO + NEGATIVE STOCK GUARD), PAYMENTS, RETURNS
// ==========================================

app.post('/api/customers', (req, res) => {
  try {
    const { name, segment, city, contactPerson, phone, email, creditLimit } = req.body ?? {};
    if (!name?.trim() || !city?.trim() || !contactPerson?.trim()) {
      return res.status(400).json({ error: 'Customer name, city, and contact person are required.' });
    }
    const count = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
    const id = `cust-${Date.now()}`;
    const code = `CUST-${String(count + 1).padStart(2, '0')}`;
    db.prepare(
      `INSERT INTO customers (id, customer_code, name, segment, city, contact_person, phone, email, credit_limit, outstanding_balance, last_order_date, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0)`
    ).run(id, code, name.trim(), segment || 'Regional Distributor', city.trim(), contactPerson.trim(), phone || '+91 XXXXX XXXXX', email || 'buyer@example.com', Number(creditLimit || 350000), TODAY_ISO);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'CUSTOMER_CREATED', 'customer', id, `Added customer ${code} — ${name.trim()} (${city.trim()}).`);
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add customer.' });
  }
});

app.post('/api/sales-orders', (req, res) => {
  try {
    const { customerId, skuId, quantity, routeZone, dispatchVehicle } = req.body ?? {};
    const qty = Number(quantity);
    if (!customerId || !skuId || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Customer, finished SKU, and positive quantity are required.' });
    }
    const sku = db
      .prepare('SELECT s.*, p.name as prod_name FROM product_skus s JOIN finished_products p ON p.id = s.product_id WHERE s.id = ?')
      .get(skuId) as { id: string; sku_code: string; prod_name: string; selling_price: number; manufacturing_cost: number; current_stock: number } | undefined;
    if (!sku) return res.status(404).json({ error: 'Selected SKU not found.' });

    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as { id: string; name: string; city: string } | undefined;
    if (!customer) return res.status(404).json({ error: 'Selected customer not found.' });

    // Strict FEFO batch check (blocks expired, quarantined, and negative stock!)
    const skuBatches = db
      .prepare('SELECT id, batch_code, expiry_date, available_qty, unit_cost, qc_status FROM product_batches WHERE sku_id = ?')
      .all(skuId) as Array<{ id: string; batch_code: string; expiry_date: string; available_qty: number; unit_cost: number; qc_status: 'Approved' | 'Pending' | 'Quarantined' | 'Rejected' }>;

    const fefo = allocateFefoBatches(
      skuBatches.map((b) => ({
        id: b.id,
        batchCode: b.batch_code,
        expiryDate: b.expiry_date,
        availableQty: b.available_qty,
        unitCost: b.unit_cost,
        qcStatus: b.qc_status,
      })),
      qty,
      TODAY_ISO
    );

    if (!fefo.ok) {
      return res.status(400).json({ error: fefo.error });
    }

    const totalRevenue = Math.round(qty * sku.selling_price * 100) / 100;
    const totalCogs = Math.round(qty * sku.manufacturing_cost * 100) / 100;
    const count = (db.prepare('SELECT COUNT(*) as c FROM sales_orders').get() as { c: number }).c;
    const orderId = `so-${Date.now()}`;
    const orderNumber = `SO-2026-${1205 + count}`;
    const dueDate = '2026-12-24';

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO sales_orders (id, order_number, customer_id, order_date, due_date, delivery_date, status, total_revenue, total_cogs, cash_received, payment_status, dispatch_vehicle, route_zone, is_demo)
         VALUES (?, ?, ?, ?, ?, NULL, 'Dispatched', ?, ?, 0, 'Unpaid', ?, ?, 0)`
      ).run(orderId, orderNumber, customerId, TODAY_ISO, dueDate, totalRevenue, totalCogs, dispatchVehicle || 'MH-12-XX-XXXX', routeZone || customer.city);

      const allocatedLabel = fefo.allocations.map((a) => `${a.batchCode} (${a.allocatedQty})`).join(', ');
      db.prepare(
        `INSERT INTO sales_order_items (id, order_id, sku_id, quantity, unit_price, unit_cost, allocated_batch_code)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(`soi-${Date.now()}`, orderId, skuId, qty, sku.selling_price, sku.manufacturing_cost, allocatedLabel);

      for (const alloc of fefo.allocations) {
        db.prepare('UPDATE product_batches SET available_qty = available_qty - ? WHERE id = ?').run(alloc.allocatedQty, alloc.batchId);
      }

      db.prepare('UPDATE product_skus SET current_stock = current_stock - ?, physical_audit_stock = physical_audit_stock - ?, last_sold_date = ? WHERE id = ?').run(
        qty,
        qty,
        TODAY_ISO,
        skuId
      );

      db.prepare('UPDATE customers SET outstanding_balance = outstanding_balance + ?, last_order_date = ? WHERE id = ?').run(
        totalRevenue,
        TODAY_ISO,
        customerId
      );

      db.prepare(
        `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
         VALUES (?, 'finished_sku', ?, ?, 'Sales Dispatch', ?, ?, ?, ?, ?, 0)`
      ).run(`mov-${Date.now()}`, skuId, `${sku.prod_name} (${sku.sku_code})`, -qty, sku.manufacturing_cost, orderNumber, new Date().toISOString(), req.authContext!.actorName);

      db.prepare(
        `INSERT INTO warehouse_dispatches (id, dispatch_code, sales_order_id, route, vehicle_number, driver_name, warehouse_zone, scheduled_date, status, is_demo)
         VALUES (?, ?, ?, ?, ?, 'Ramesh Yadav', 'Dispatch Bay 1', ?, 'In Transit', 0)`
      ).run(`dsp-${Date.now()}`, `DSP-${orderNumber.slice(-4)}`, orderId, routeZone || customer.city, dispatchVehicle || 'MH-12-XX-XXXX', TODAY_ISO);

      logAudit(
        req.authContext!.actorName,
        req.authContext!.portal,
        'SALES_ORDER_DISPATCHED',
        'sales_order',
        orderId,
        `Created & dispatched ${orderNumber} for ${customer.name} (${qty} × ${sku.sku_code}, FEFO: ${allocatedLabel}, Revenue ₹${totalRevenue}).`
      );
    });

    tx();
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create order.' });
  }
});

app.post('/api/sales-orders/:id/payment', (req, res) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than zero.' });
    }
    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(req.params.id) as
      | { id: string; order_number: string; customer_id: string; total_revenue: number; cash_received: number; due_date: string }
      | undefined;
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    const remaining = Math.round((order.total_revenue - order.cash_received) * 100) / 100;
    if (amount > remaining + 0.01) {
      return res.status(400).json({ error: `Payment exceeds remaining balance of ₹${remaining.toLocaleString('en-IN')}.` });
    }

    const newCash = Math.round((order.cash_received + amount) * 100) / 100;
    const newStatus = newCash >= order.total_revenue - 0.01 ? 'Paid' : order.due_date < TODAY_ISO ? 'Overdue' : 'Partial';

    const tx = db.transaction(() => {
      db.prepare('UPDATE sales_orders SET cash_received = ?, payment_status = ? WHERE id = ?').run(newCash, newStatus, order.id);
      db.prepare('UPDATE customers SET outstanding_balance = MAX(0, outstanding_balance - ?) WHERE id = ?').run(amount, order.customer_id);
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'PAYMENT_RECEIVED', 'sales_order', order.id, `Recorded ₹${amount.toLocaleString('en-IN')} cash received on ${order.order_number} (Status: ${newStatus}).`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record payment.' });
  }
});

app.post('/api/sales-orders/:id/return', (req, res) => {
  try {
    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(req.params.id) as
      | { id: string; order_number: string; customer_id: string; status: string; total_revenue: number; cash_received: number }
      | undefined;
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.status === 'Returned' || order.status === 'Cancelled') {
      return res.status(409).json({ error: 'Order is already returned or cancelled.' });
    }
    const items = db.prepare('SELECT * FROM sales_order_items WHERE order_id = ?').all(order.id) as Array<{
      sku_id: string;
      quantity: number;
      unit_cost: number;
    }>;

    const tx = db.transaction(() => {
      db.prepare(`UPDATE sales_orders SET status = 'Returned' WHERE id = ?`).run(order.id);
      const balanceReduction = Math.max(0, order.total_revenue - order.cash_received);
      db.prepare('UPDATE customers SET outstanding_balance = MAX(0, outstanding_balance - ?) WHERE id = ?').run(balanceReduction, order.customer_id);

      for (const item of items) {
        // Place returned packs into QC Quarantine batch so expired/damaged returns never re-enter sellable FEFO stock automatically
        const retBatchId = `bat-ret-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        db.prepare(
          `INSERT INTO product_batches (id, batch_code, sku_id, work_order_id, manufacture_date, expiry_date, initial_qty, available_qty, unit_cost, qc_status, warehouse_zone, is_demo)
           VALUES (?, ?, ?, NULL, ?, '2027-02-28', ?, ?, ?, 'Quarantined', 'Returns QC Hold', 0)`
        ).run(retBatchId, `RET-${order.order_number.slice(-4)}`, item.sku_id, TODAY_ISO, item.quantity, item.quantity, item.unit_cost);

        db.prepare(
          `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
           VALUES (?, 'finished_sku', ?, ?, 'Customer Return', ?, ?, ?, ?, ?, 0)`
        ).run(`mov-${Date.now()}-${Math.floor(Math.random() * 1000)}`, item.sku_id, item.sku_id, item.quantity, item.unit_cost, order.order_number, new Date().toISOString(), req.authContext!.actorName);
      }

      logAudit(req.authContext!.actorName, req.authContext!.portal, 'SALES_ORDER_RETURNED', 'sales_order', order.id, `Processed customer return on ${order.order_number}; stock routed to Returns QC Hold.`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Return processing failed.' });
  }
});

// ==========================================
// PROCUREMENT, FINANCE, DISPATCH, WORKFLOWS, NOTIFICATIONS
// ==========================================

app.post('/api/purchase-orders', (req, res) => {
  try {
    const { supplierId, rawMaterialId, quantity, expectedDate } = req.body ?? {};
    const qty = Number(quantity);
    if (!supplierId || !rawMaterialId || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Supplier, raw material, and positive quantity are required.' });
    }
    const rm = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(rawMaterialId) as { unit: string; unit_cost: number; name: string } | undefined;
    if (!rm) return res.status(404).json({ error: 'Raw material not found.' });

    const count = (db.prepare('SELECT COUNT(*) as c FROM purchase_orders').get() as { c: number }).c;
    const id = `po-${Date.now()}`;
    const poNum = `PO-2026-${801 + count}`;
    const total = Math.round(qty * rm.unit_cost * 100) / 100;

    db.prepare(
      `INSERT INTO purchase_orders (id, po_number, supplier_id, raw_material_id, quantity, unit, unit_cost, total_amount, order_date, expected_date, status, payment_status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Ordered', 'Pending', 0)`
    ).run(id, poNum, supplierId, rawMaterialId, qty, rm.unit, rm.unit_cost, total, TODAY_ISO, expectedDate || '2026-12-14');

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'PO_CREATED', 'purchase_order', id, `Raised ${poNum} for ${qty} ${rm.unit} of ${rm.name} (₹${total}).`);
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create purchase order.' });
  }
});

app.post('/api/purchase-orders/:id/receive', (req, res) => {
  try {
    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id) as
      | { id: string; po_number: string; supplier_id: string; raw_material_id: string; quantity: number; unit: string; unit_cost: number; total_amount: number; status: string }
      | undefined;
    if (!po) return res.status(404).json({ error: 'Purchase order not found.' });
    if (po.status === 'Received') return res.status(409).json({ error: 'PO already received.' });

    const rm = db.prepare('SELECT name FROM raw_materials WHERE id = ?').get(po.raw_material_id) as { name: string };
    const tx = db.transaction(() => {
      db.prepare(`UPDATE purchase_orders SET status = 'Received' WHERE id = ?`).run(po.id);
      db.prepare('UPDATE raw_materials SET current_stock = current_stock + ?, physical_audit_stock = physical_audit_stock + ?, last_restocked = ? WHERE id = ?').run(
        po.quantity,
        po.quantity,
        TODAY_ISO,
        po.raw_material_id
      );
      db.prepare('UPDATE suppliers SET payable_balance = payable_balance + ? WHERE id = ?').run(po.total_amount, po.supplier_id);
      db.prepare(
        `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
         VALUES (?, 'raw_material', ?, ?, 'Purchase GRN', ?, ?, ?, ?, ?, 0)`
      ).run(`mov-${Date.now()}`, po.raw_material_id, rm.name, po.quantity, po.unit_cost, po.po_number, new Date().toISOString(), req.authContext!.actorName);
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'PO_GRN_RECEIVED', 'purchase_order', po.id, `Received ${po.quantity} ${po.unit} of ${rm.name} via ${po.po_number}.`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to receive PO.' });
  }
});

app.post('/api/purchase-orders/:id/pay', (req, res) => {
  try {
    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id) as
      | { id: string; po_number: string; supplier_id: string; total_amount: number; payment_status: string }
      | undefined;
    if (!po) return res.status(404).json({ error: 'PO not found.' });
    if (po.payment_status === 'Paid') return res.status(409).json({ error: 'PO already paid.' });

    const tx = db.transaction(() => {
      db.prepare(`UPDATE purchase_orders SET payment_status = 'Paid' WHERE id = ?`).run(po.id);
      db.prepare('UPDATE suppliers SET payable_balance = MAX(0, payable_balance - ?) WHERE id = ?').run(po.total_amount, po.supplier_id);
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'SUPPLIER_PAID', 'purchase_order', po.id, `Settled supplier payment of ₹${po.total_amount} for ${po.po_number}.`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Payment settlement failed.' });
  }
});

app.post('/api/expenses', (req, res) => {
  try {
    const { department, category, description, amount, paymentStatus } = req.body ?? {};
    const amt = Number(amount);
    if (!department || !category || !description?.trim() || !Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ error: 'Department, category, description, and positive amount are required.' });
    }
    const count = (db.prepare('SELECT COUNT(*) as c FROM financial_expenses').get() as { c: number }).c;
    const id = `exp-${Date.now()}`;
    const code = `EXP-2612-${String(count + 1).padStart(2, '0')}`;
    db.prepare(
      `INSERT INTO financial_expenses (id, expense_code, date, department, category, description, amount, payment_status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(id, code, TODAY_ISO, department, category, description.trim(), amt, paymentStatus || 'Paid');

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'EXPENSE_LOGGED', 'expense', id, `Logged ${code} (₹${amt}) under ${department}.`);
    syncNotificationsEngine();
    res.status(201).json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save expense.' });
  }
});

app.patch('/api/dispatches/:id', (req, res) => {
  try {
    const { status } = req.body ?? {};
    if (!['Scheduled', 'Loading', 'In Transit', 'Delivered', 'Delayed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid dispatch status.' });
    }
    const d = db.prepare('SELECT sales_order_id, dispatch_code FROM warehouse_dispatches WHERE id = ?').get(req.params.id) as
      | { sales_order_id: string; dispatch_code: string }
      | undefined;
    if (!d) return res.status(404).json({ error: 'Dispatch not found.' });

    const tx = db.transaction(() => {
      db.prepare('UPDATE warehouse_dispatches SET status = ? WHERE id = ?').run(status, req.params.id);
      if (status === 'Delivered') {
        db.prepare(`UPDATE sales_orders SET status = 'Delivered', delivery_date = ? WHERE id = ?`).run(TODAY_ISO, d.sales_order_id);
      } else if (status === 'Delayed') {
        db.prepare(`UPDATE sales_orders SET status = 'Delayed' WHERE id = ?`).run(d.sales_order_id);
      }
      logAudit(req.authContext!.actorName, req.authContext!.portal, 'DISPATCH_UPDATED', 'warehouse_dispatch', req.params.id, `${d.dispatch_code} updated to ${status}.`);
    });
    tx();
    syncNotificationsEngine();
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Dispatch update failed.' });
  }
});

app.patch('/api/workflows/:id/toggle', (req, res) => {
  try {
    const rule = db.prepare('SELECT id, name, enabled FROM workflow_rules WHERE id = ?').get(req.params.id) as
      | { id: string; name: string; enabled: number }
      | undefined;
    if (!rule) return res.status(404).json({ error: 'Rule not found.' });
    const next = rule.enabled ? 0 : 1;
    db.prepare('UPDATE workflow_rules SET enabled = ? WHERE id = ?').run(next, rule.id);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'WORKFLOW_TOGGLED', 'workflow_rule', rule.id, `${rule.name} ${next ? 'enabled' : 'paused'}.`);
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to toggle workflow.' });
  }
});

app.post('/api/workflows/run', (req, res) => {
  try {
    const now = new Date().toISOString();
    db.prepare('UPDATE workflow_rules SET last_triggered_at = ?, executions_count = executions_count + 1 WHERE enabled = 1').run(now);
    syncNotificationsEngine();
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'WORKFLOW_ENGINE_EXECUTED', 'workflow_rule', 'all', 'Executed all enabled deterministic business rules and refreshed notifications.');
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Workflow run failed.' });
  }
});

app.patch('/api/notifications/:id', (req, res) => {
  try {
    const { status } = req.body ?? {};
    if (!['unread', 'read', 'dismissed', 'resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid notification status.' });
    }
    db.prepare('UPDATE notifications SET status = ? WHERE id = ?').run(status, req.params.id);
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Notification update failed.' });
  }
});

app.patch('/api/settings/thresholds', (req, res) => {
  try {
    const current = getCompanySettings().thresholds;
    const next: NotificationThresholds = {
      expiryWarningDays: Math.max(1, Number(req.body?.expiryWarningDays ?? current.expiryWarningDays)),
      unsoldAgeDays: Math.max(7, Number(req.body?.unsoldAgeDays ?? current.unsoldAgeDays)),
      wastageThresholdPct: Math.max(0.5, Number(req.body?.wastageThresholdPct ?? current.wastageThresholdPct)),
      lateCheckinCutoff: String(req.body?.lateCheckinCutoff ?? current.lateCheckinCutoff),
      unusualExpenseMultiplier: Math.max(1.2, Number(req.body?.unusualExpenseMultiplier ?? current.unusualExpenseMultiplier)),
      overduePaymentGraceDays: Math.max(0, Number(req.body?.overduePaymentGraceDays ?? current.overduePaymentGraceDays)),
    };
    db.prepare('UPDATE company_settings SET thresholds_json = ? WHERE id = 1').run(JSON.stringify(next));
    syncNotificationsEngine();
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'THRESHOLDS_UPDATED', 'company_settings', '1', `Updated alert thresholds: expiry ${next.expiryWarningDays}d, wastage ${next.wastageThresholdPct}%, unsold ${next.unsoldAgeDays}d.`);
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save thresholds.' });
  }
});

app.post('/api/settings/reset-demo', (req, res) => {
  try {
    seedDemoDatabase(true);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'DEMO_DATA_RESET', 'database', 'nutriva_foods.db', 'Reset demonstration dataset to clean initial state.');
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset demo data.' });
  }
});

// ==========================================
// BRAND LOGO & PACKAGING IMAGE STUDIO (SECTION 8)
// ==========================================

app.post('/api/brand/logo', (req, res) => {
  try {
    const { dataUrl } = req.body ?? {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Please supply a valid image file (PNG, JPG, WebP, or SVG).' });
    }
    const saved = saveOfficialLogoFromDataUrl(dataUrl);
    const now = new Date().toISOString();
    db.prepare('UPDATE company_settings SET official_logo_url = ?, official_logo_uploaded_at = ? WHERE id = 1').run(saved.publicUrl, now);
    logAudit(req.authContext!.actorName, req.authContext!.portal, 'OFFICIAL_LOGO_UPLOADED', 'company_settings', '1', `Uploaded official NUTRIVA Foods logo (${saved.filename}). Packaging generation unlocked.`);
    res.json(buildBootstrapPayload());
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Logo upload failed.' });
  }
});

app.post('/api/brand/packaging/generate', (req, res) => {
  try {
    const settings = getCompanySettings();
    const logoDataUri = getOfficialLogoDataUri(settings.officialLogoUrl);
    if (!logoDataUri) {
      return res.status(400).json({
        error: 'Official NUTRIVA Foods logo must be uploaded first before generating original product packaging images.',
      });
    }

    const { productId, forceRegenerate } = req.body ?? {};
    const allProducts = getAllFinishedProducts();
    const targets = productId ? allProducts.filter((p) => p.id === productId) : allProducts;
    if (targets.length === 0) {
      return res.status(404).json({ error: 'Finished product not found.' });
    }

    let generatedCount = 0;
    const now = new Date().toISOString();
    const updateStmt = db.prepare('UPDATE finished_products SET packaging_image_url = ?, packaging_generated_at = ? WHERE id = ?');

    for (const prod of targets) {
      // Generate once and reuse unless explicitly regenerated after a new logo upload
      if (prod.packagingImageUrl && !forceRegenerate) continue;
      const asset = generateAndSavePackagingAsset(prod, logoDataUri);
      updateStmt.run(asset.publicUrl, now, prod.id);
      generatedCount++;
    }

    logAudit(
      req.authContext!.actorName,
      req.authContext!.portal,
      'PACKAGING_IMAGES_GENERATED',
      'finished_products',
      productId || 'all-20',
      `Generated & stored ${generatedCount} original packaging asset(s) using the official NUTRIVA Foods logo.`
    );

    res.json({ ...buildBootstrapPayload(), generatedCount });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Packaging generation failed.' });
  }
});

// ==========================================
// SERVER-SIDE AI BUSINESS INTELLIGENCE (SECTION 7)
// ==========================================

app.post('/api/ai/analyze', async (req, res) => {
  try {
    const { mode, question, whatIfScenario } = req.body ?? {};
    const allowedModes = ['performance', 'forecast', 'inventory_production', 'risks', 'qa', 'what_if'] as const;
    if (!allowedModes.includes(mode)) {
      return res.status(400).json({ error: 'Invalid AI analysis mode.' });
    }
    if (mode === 'qa' && (!question || String(question).trim().length < 3)) {
      return res.status(400).json({ error: 'Please enter a specific business question.' });
    }

    const snapshot = buildAiSnapshot();
    const result = await runAiBusinessIntelligence({
      mode,
      question: question ? String(question).trim().slice(0, 500) : undefined,
      whatIfScenario,
      snapshot,
    });

    logAudit(req.authContext!.actorName, req.authContext!.portal, 'AI_BI_QUERY', 'ai_bi', mode, `Executed AI Business Intelligence (${mode}).`);
    res.json(result);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const isMissingKey = rawMsg.includes('GEMINI_API_KEY');
    const isBusy = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('429');
    const safeMessage = isMissingKey
      ? 'Server AI key is not configured. Set GEMINI_API_KEY in server environment variables.'
      : isBusy
        ? 'The AI service is temporarily experiencing high demand. Please retry in a moment.'
        : 'AI analysis could not be completed right now. Please try again.';
    res.status(502).json({ error: safeMessage });
  }
});

// ==========================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ==========================================

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NUTRIVA Foods Business Management Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
