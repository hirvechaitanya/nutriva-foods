import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type {
  AnnouncementRecord,
  AttendanceRecord,
  AuditLogEntry,
  BomItem,
  CompanySettings,
  Customer,
  DepartmentBudget,
  Employee,
  FinancialExpense,
  FinishedProduct,
  LeaveRequest,
  NotificationItem,
  NotificationThresholds,
  PayslipRecord,
  ProductBatch,
  ProductCategory,
  ProductSku,
  PurchaseOrder,
  QualityInspection,
  RawMaterial,
  SalesOrder,
  SalesOrderItem,
  StockMovement,
  Supplier,
  TaskRecord,
  WarehouseDispatch,
  WorkOrder,
  WorkflowRule,
} from '../src/types/erp';
import { evaluateNotificationRules } from '../src/lib/businessRules';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'nutriva_foods.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const TODAY_ISO = '2026-12-09';

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      location TEXT NOT NULL,
      gstin TEXT NOT NULL,
      fssai_license TEXT NOT NULL,
      official_logo_url TEXT,
      official_logo_uploaded_at TEXT,
      auth_mode TEXT NOT NULL DEFAULT 'evaluation_open',
      thresholds_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      employee_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      department TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      shift TEXT NOT NULL,
      joining_date TEXT NOT NULL,
      monthly_salary REAL NOT NULL,
      status TEXT NOT NULL,
      manager_name TEXT NOT NULL,
      emergency_contact TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      date TEXT NOT NULL,
      check_in TEXT,
      check_out TEXT,
      hours_worked REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 1,
      UNIQUE(employee_id, date)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      assigned_to_id TEXT NOT NULL REFERENCES employees(id),
      department TEXT NOT NULL,
      due_date TEXT NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL,
      progress_pct INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      leave_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      days INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL,
      applied_at TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS payslips (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL REFERENCES employees(id),
      month_label TEXT NOT NULL,
      basic_pay REAL NOT NULL,
      hra REAL NOT NULL,
      allowances REAL NOT NULL,
      pf_deduction REAL NOT NULL,
      tax_deduction REAL NOT NULL,
      net_pay REAL NOT NULL,
      payment_status TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      department TEXT NOT NULL,
      published_date TEXT NOT NULL,
      author TEXT NOT NULL,
      priority TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      supplier_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      category TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      phone TEXT NOT NULL,
      on_time_rate_pct REAL NOT NULL,
      quality_rating REAL NOT NULL,
      payable_balance REAL NOT NULL DEFAULT 0,
      payment_due_date TEXT,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS raw_materials (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      current_stock REAL NOT NULL CHECK (current_stock >= 0),
      physical_audit_stock REAL NOT NULL CHECK (physical_audit_stock >= 0),
      min_stock REAL NOT NULL CHECK (min_stock >= 0),
      unit_cost REAL NOT NULL CHECK (unit_cost >= 0),
      supplier_id TEXT NOT NULL REFERENCES suppliers(id),
      last_restocked TEXT NOT NULL,
      storage_zone TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS finished_products (
      id TEXT PRIMARY KEY,
      product_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      shelf_life_days INTEGER NOT NULL,
      flavor_profile TEXT NOT NULL,
      packaging_image_url TEXT,
      packaging_generated_at TEXT,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS product_skus (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES finished_products(id),
      sku_code TEXT UNIQUE NOT NULL,
      pack_size_label TEXT NOT NULL,
      pack_weight_grams INTEGER NOT NULL,
      selling_price REAL NOT NULL CHECK (selling_price > 0),
      manufacturing_cost REAL NOT NULL CHECK (manufacturing_cost > 0),
      current_stock INTEGER NOT NULL CHECK (current_stock >= 0),
      physical_audit_stock INTEGER NOT NULL CHECK (physical_audit_stock >= 0),
      min_stock INTEGER NOT NULL CHECK (min_stock >= 0),
      last_sold_date TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS product_batches (
      id TEXT PRIMARY KEY,
      batch_code TEXT UNIQUE NOT NULL,
      sku_id TEXT NOT NULL REFERENCES product_skus(id),
      work_order_id TEXT,
      manufacture_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      initial_qty INTEGER NOT NULL,
      available_qty INTEGER NOT NULL CHECK (available_qty >= 0),
      unit_cost REAL NOT NULL,
      qc_status TEXT NOT NULL,
      warehouse_zone TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bom_items (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES finished_products(id),
      raw_material_id TEXT NOT NULL REFERENCES raw_materials(id),
      qty_per_100kg REAL NOT NULL,
      UNIQUE(product_id, raw_material_id)
    );

    CREATE TABLE IF NOT EXISTS work_orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      sku_id TEXT NOT NULL REFERENCES product_skus(id),
      planned_qty INTEGER NOT NULL,
      produced_qty INTEGER NOT NULL DEFAULT 0,
      wastage_qty INTEGER NOT NULL DEFAULT 0,
      wastage_pct REAL NOT NULL DEFAULT 0,
      stage TEXT NOT NULL,
      scheduled_start TEXT NOT NULL,
      scheduled_end TEXT NOT NULL,
      supervisor_name TEXT NOT NULL,
      material_shortage_note TEXT,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS quality_inspections (
      id TEXT PRIMARY KEY,
      inspection_code TEXT UNIQUE NOT NULL,
      batch_id TEXT NOT NULL REFERENCES product_batches(id),
      inspected_by TEXT NOT NULL,
      inspection_date TEXT NOT NULL,
      moisture_pct REAL NOT NULL,
      crispness_score INTEGER NOT NULL,
      packaging_seal_ok INTEGER NOT NULL,
      hygiene_pass INTEGER NOT NULL,
      wastage_pct REAL NOT NULL,
      result TEXT NOT NULL,
      remarks TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      item_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      movement_type TEXT NOT NULL,
      quantity_delta REAL NOT NULL,
      unit_cost REAL NOT NULL,
      reference_code TEXT NOT NULL,
      created_at TEXT NOT NULL,
      performed_by TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      customer_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      segment TEXT NOT NULL,
      city TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      credit_limit REAL NOT NULL,
      outstanding_balance REAL NOT NULL DEFAULT 0,
      last_order_date TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sales_orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      customer_id TEXT NOT NULL REFERENCES customers(id),
      order_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      delivery_date TEXT,
      status TEXT NOT NULL,
      total_revenue REAL NOT NULL,
      total_cogs REAL NOT NULL,
      cash_received REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL,
      dispatch_vehicle TEXT,
      route_zone TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sales_order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES sales_orders(id),
      sku_id TEXT NOT NULL REFERENCES product_skus(id),
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      unit_cost REAL NOT NULL,
      allocated_batch_code TEXT
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      po_number TEXT UNIQUE NOT NULL,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id),
      raw_material_id TEXT NOT NULL REFERENCES raw_materials(id),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_cost REAL NOT NULL,
      total_amount REAL NOT NULL,
      order_date TEXT NOT NULL,
      expected_date TEXT NOT NULL,
      status TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS financial_expenses (
      id TEXT PRIMARY KEY,
      expense_code TEXT UNIQUE NOT NULL,
      date TEXT NOT NULL,
      department TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_status TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS department_budgets (
      department TEXT PRIMARY KEY,
      monthly_budget REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS warehouse_dispatches (
      id TEXT PRIMARY KEY,
      dispatch_code TEXT UNIQUE NOT NULL,
      sales_order_id TEXT NOT NULL REFERENCES sales_orders(id),
      route TEXT NOT NULL,
      vehicle_number TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      warehouse_zone TEXT NOT NULL,
      scheduled_date TEXT NOT NULL,
      status TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS workflow_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      condition_summary TEXT NOT NULL,
      automated_action TEXT NOT NULL,
      department TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_triggered_at TEXT,
      executions_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      rule_key TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      related_record_type TEXT NOT NULL,
      related_record_id TEXT NOT NULL,
      related_record_label TEXT NOT NULL,
      date TEXT NOT NULL,
      priority TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unread',
      target_portal TEXT NOT NULL DEFAULT 'owner',
      target_employee_id TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      portal TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT NOT NULL
    );
  `);
}

export function logAudit(
  actor: string,
  portal: AuditLogEntry['portal'],
  action: string,
  entityType: string,
  entityId: string,
  details: string
): void {
  const id = `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  db.prepare(
    `INSERT INTO audit_logs (id, timestamp, actor, portal, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, new Date().toISOString(), actor, portal, action, entityType, entityId, details);
}

export function seedDemoDatabase(forceReset = false): void {
  initSchema();
  const existing = db.prepare('SELECT COUNT(*) as c FROM finished_products').get() as { c: number };
  if (existing.c > 0 && !forceReset) {
    // Ensure legacy local DB instances automatically receive masked identifiers and the official logo
    db.prepare(
      `UPDATE company_settings
       SET location = 'Pune, Maharashtra, India',
           gstin = '27XXXXXXXX1Z5',
           fssai_license = '115XXXXXXXX942',
           official_logo_url = COALESCE(official_logo_url, '/assets/aistudio/NUTRIVA_Foods_logo_08831fa3.png'),
           official_logo_uploaded_at = COALESCE(official_logo_uploaded_at, '2026-12-09T08:00:00Z')
       WHERE id = 1 AND (gstin = '27AABCN4829K1Z5' OR location LIKE '%Chakan%' OR official_logo_url IS NULL)`
    ).run();
    db.prepare(`UPDATE employees SET phone = '+91 XXXXX XXXXX' WHERE phone LIKE '+91 98%'`).run();
    db.prepare(`UPDATE employees SET emergency_contact = '+91 XXXXX XXXXX' WHERE emergency_contact LIKE '+91 98%'`).run();
    db.prepare(`UPDATE suppliers SET phone = '+91 XXXXX XXXXX' WHERE phone LIKE '+91 98%'`).run();
    db.prepare(`UPDATE customers SET phone = '+91 XXXXX XXXXX' WHERE phone LIKE '+91 98%'`).run();
    db.prepare(`UPDATE sales_orders SET dispatch_vehicle = 'MH-12-XX-XXXX' WHERE dispatch_vehicle LIKE 'MH12-%' OR dispatch_vehicle LIKE 'MH14-%'`).run();
    db.prepare(`UPDATE warehouse_dispatches SET vehicle_number = 'MH-12-XX-XXXX' WHERE vehicle_number LIKE 'MH12-%' OR vehicle_number LIKE 'MH14-%'`).run();
    syncNotificationsEngine();
    return;
  }

  const runSeed = db.transaction(() => {
    if (forceReset) {
      const tables = [
        'audit_logs',
        'notifications',
        'workflow_rules',
        'warehouse_dispatches',
        'department_budgets',
        'financial_expenses',
        'purchase_orders',
        'sales_order_items',
        'sales_orders',
        'customers',
        'stock_movements',
        'quality_inspections',
        'work_orders',
        'bom_items',
        'product_batches',
        'product_skus',
        'finished_products',
        'raw_materials',
        'suppliers',
        'announcements',
        'payslips',
        'leave_requests',
        'tasks',
        'attendance',
        'employees',
        'company_settings',
      ];
      for (const t of tables) {
        db.exec(`DELETE FROM ${t}`);
      }
    }

    const defaultThresholds: NotificationThresholds = {
      expiryWarningDays: 15,
      unsoldAgeDays: 45,
      wastageThresholdPct: 4.5,
      lateCheckinCutoff: '09:15',
      unusualExpenseMultiplier: 2.2,
      overduePaymentGraceDays: 0,
    };

    db.prepare(
      `INSERT INTO company_settings
       (id, company_name, tagline, location, gstin, fssai_license, official_logo_url, official_logo_uploaded_at, auth_mode, thresholds_json)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, 'evaluation_open', ?)`
    ).run(
      'NUTRIVA Foods',
      'Fresh Quality. Reliable Production.',
      'Pune, Maharashtra, India',
      '27XXXXXXXX1Z5',
      '115XXXXXXXX942',
      '/assets/aistudio/NUTRIVA_Foods_logo_08831fa3.png',
      '2026-12-09T08:00:00Z',
      JSON.stringify(defaultThresholds)
    );

    // 1. Employees across all 7 departments
    const employees: Array<[string, string, string, string, string, string, string, string, string, number, string, string, string]> = [
      ['emp-01', 'NV-101', 'Vikram Deshmukh', 'Managing Director', 'Administration', 'vikram.deshmukh@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2021-04-01', 145000, 'Active', 'Board', '+91 XXXXX XXXXX'],
      ['emp-02', 'NV-102', 'Priya Kulkarni', 'Production Line Supervisor', 'Production', 'priya.kulkarni@nutrivafoods.example', '+91 XXXXX XXXXX', 'Morning (07:00-15:30)', '2022-02-14', 52000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-03', 'NV-103', 'Meera Joshi', 'Quality Assurance Lead', 'Quality Control', 'meera.joshi@nutrivafoods.example', '+91 XXXXX XXXXX', 'Morning (07:00-15:30)', '2022-06-01', 56000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-04', 'NV-104', 'Siddharth Patil', 'Warehouse & FEFO Manager', 'Inventory and Warehouse', 'siddharth.patil@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2022-08-15', 48000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-05', 'NV-105', 'Snehal Jadhav', 'Regional Sales Manager', 'Sales and Marketing', 'snehal.jadhav@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2023-01-10', 64000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-06', 'NV-106', 'Aditya Gokhale', 'Senior Accounts Officer', 'Finance and Accounts', 'aditya.gokhale@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2022-11-01', 58000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-07', 'NV-107', 'Kavita Bhosale', 'Procurement Specialist', 'Procurement and Supply Chain', 'kavita.bhosale@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2023-03-01', 49000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-08', 'NV-108', 'Omkar Shinde', 'Fryer & Extruder Operator', 'Production', 'omkar.shinde@nutrivafoods.example', '+91 XXXXX XXXXX', 'Morning (07:00-15:30)', '2023-05-20', 31000, 'Active', 'Priya Kulkarni', '+91 XXXXX XXXXX'],
      ['emp-09', 'NV-109', 'Neha Chavan', 'Baking & Oven Technician', 'Production', 'neha.chavan@nutrivafoods.example', '+91 XXXXX XXXXX', 'Evening (15:00-23:30)', '2023-09-12', 33000, 'Active', 'Priya Kulkarni', '+91 XXXXX XXXXX'],
      ['emp-10', 'NV-110', 'Rajeshwar Pawar', 'QC Lab Analyst', 'Quality Control', 'rajeshwar.pawar@nutrivafoods.example', '+91 XXXXX XXXXX', 'Evening (15:00-23:30)', '2024-01-08', 36000, 'Active', 'Meera Joshi', '+91 XXXXX XXXXX'],
      ['emp-11', 'NV-111', 'Ananya Sawant', 'HR & Compliance Coordinator', 'Administration', 'ananya.sawant@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2024-02-01', 42000, 'Active', 'Vikram Deshmukh', '+91 XXXXX XXXXX'],
      ['emp-12', 'NV-112', 'Pranav More', 'Dispatch & Fleet Coordinator', 'Inventory and Warehouse', 'pranav.more@nutrivafoods.example', '+91 XXXXX XXXXX', 'Morning (07:00-15:30)', '2024-04-15', 34000, 'Active', 'Siddharth Patil', '+91 XXXXX XXXXX'],
      ['emp-13', 'NV-113', 'Madhuri Kale', 'Key Account Executive', 'Sales and Marketing', 'madhuri.kale@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2024-07-01', 41000, 'Active', 'Snehal Jadhav', '+91 XXXXX XXXXX'],
      ['emp-14', 'NV-114', 'Tejas Mane', 'Supply Chain Analyst', 'Procurement and Supply Chain', 'tejas.mane@nutrivafoods.example', '+91 XXXXX XXXXX', 'General (09:00-17:30)', '2025-01-10', 38000, 'On Leave', 'Kavita Bhosale', '+91 XXXXX XXXXX'],
    ];

    const empStmt = db.prepare(
      `INSERT INTO employees (id, employee_code, full_name, role_title, department, email, phone, shift, joining_date, monthly_salary, status, manager_name, emergency_contact, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const e of employees) empStmt.run(...e);

    // Attendance records (past 5 working days + today 2026-12-09)
    const attDates = ['2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-09'];
    const attStmt = db.prepare(
      `INSERT INTO attendance (id, employee_id, date, check_in, check_out, hours_worked, status, notes, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    let attIdx = 1;
    for (const d of attDates) {
      for (const e of employees) {
        const empId = e[0];
        if (empId === 'emp-14' && d >= '2026-12-08') {
          attStmt.run(`att-${attIdx++}`, empId, d, null, null, 0, 'On Leave', 'Approved Earned Leave');
          continue;
        }
        // Create realistic missing check-in for emp-12 on today to trigger alert
        if (empId === 'emp-12' && d === '2026-12-09') {
          continue;
        }
        // Create repeated late pattern for emp-08 (3 late days)
        const isLate = empId === 'emp-08' && (d === '2026-12-05' || d === '2026-12-07' || d === '2026-12-09');
        const isToday = d === '2026-12-09';
        const checkIn = isLate ? '07:42' : e[7].startsWith('Morning') ? '06:58' : e[7].startsWith('Evening') ? '14:56' : '08:57';
        const checkOut = isToday ? null : e[7].startsWith('Morning') ? '15:34' : e[7].startsWith('Evening') ? '23:32' : '17:38';
        const hrs = isToday ? 4.5 : isLate ? 7.8 : 8.5;
        attStmt.run(
          `att-${attIdx++}`,
          empId,
          d,
          checkIn,
          checkOut,
          hrs,
          isLate ? 'Late' : 'Present',
          isLate ? 'Traffic delay at Nashik Phata' : ''
        );
      }
    }

    // Tasks
    const tasks: Array<[string, string, string, string, string, string, string, string, number]> = [
      ['tsk-01', 'Calibrate Potato Slicer Blades (Line 1)', 'Verify 1.35mm slice uniformity before Classic Salted and Masala Chips run.', 'emp-02', 'Production', '2026-12-10', 'high', 'In Progress', 65],
      ['tsk-02', 'Moisture & Peroxide Lab Assay — Batch B2612-04', 'Complete FSSAI shelf-life stability report for Butter Cookies.', 'emp-03', 'Quality Control', '2026-12-09', 'high', 'In Progress', 80],
      ['tsk-03', 'Reconcile Cold Store A Potato Weighbridge Variance', 'Investigate 45 kg variance between system stock and physical audit.', 'emp-04', 'Inventory and Warehouse', '2026-12-07', 'critical', 'Overdue', 35],
      ['tsk-04', 'Follow up Overdue Receivable — Sahyadri Supermart', 'Confirm RTGS remittance for SO-2026-1004 before next dispatch.', 'emp-06', 'Finance and Accounts', '2026-12-08', 'high', 'Overdue', 50],
      ['tsk-05', 'Finalize Q1 Packaging Film Rate Contract', 'Negotiate 3-month BOPP film pricing with Pune Flexipack.', 'emp-07', 'Procurement and Supply Chain', '2026-12-12', 'medium', 'Pending', 20],
      ['tsk-06', 'Sanitize Seasoning Tumbler Drum #2', 'Allergen-free cleaning protocol between Cream & Onion and Peri Peri shifts.', 'emp-08', 'Production', '2026-12-09', 'high', 'Completed', 100],
      ['tsk-07', 'Prepare Pune West Distributor Festive Display Plan', 'Allocate counter racks for 20 finished SKUs across Kothrud & Baner.', 'emp-05', 'Sales and Marketing', '2026-12-14', 'medium', 'In Progress', 45],
      ['tsk-08', 'Update Monthly Shift Roster & Fire Drill Log', 'Record Pune plant statutory safety drill attendance.', 'emp-11', 'Administration', '2026-12-11', 'low', 'Pending', 15],
      ['tsk-09', 'Verify Oven Conveyor Temperature Profile', 'Maintain 195°C bake curve for Glucose & Coconut Biscuits.', 'emp-09', 'Production', '2026-12-10', 'medium', 'In Progress', 70],
      ['tsk-10', 'Seal Integrity Inspection on 50g Pouch Line', 'Perform vacuum-chamber leak tests on 40 random pouches per hour.', 'emp-02', 'Production', '2026-12-09', 'high', 'Pending', 25],
    ];
    const tskStmt = db.prepare(
      `INSERT INTO tasks (id, title, description, assigned_to_id, department, due_date, priority, status, progress_pct, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const t of tasks) tskStmt.run(...t);

    // Leave Requests
    const leaves: Array<[string, string, string, string, string, number, string, string, string]> = [
      ['lv-01', 'emp-02', 'Casual Leave', '2026-12-16', '2026-12-17', 2, 'Family function in Satara', 'Pending', '2026-12-08'],
      ['lv-02', 'emp-09', 'Sick Leave', '2026-12-11', '2026-12-11', 1, 'Dental appointment in Pimpri', 'Pending', '2026-12-09'],
      ['lv-03', 'emp-14', 'Earned Leave', '2026-12-08', '2026-12-11', 4, 'Annual family trip', 'Approved', '2026-12-01'],
      ['lv-04', 'emp-13', 'Casual Leave', '2026-11-28', '2026-11-28', 1, 'Personal errand', 'Rejected', '2026-11-25'],
    ];
    const lvStmt = db.prepare(
      `INSERT INTO leave_requests (id, employee_id, leave_type, start_date, end_date, days, reason, status, applied_at, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const l of leaves) lvStmt.run(...l);

    // Payslips (Demo records for Nov 2026 & Oct 2026)
    const payStmt = db.prepare(
      `INSERT INTO payslips (id, employee_id, month_label, basic_pay, hra, allowances, pf_deduction, tax_deduction, net_pay, payment_status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    let payIdx = 1;
    for (const monthLabel of ['November 2026', 'October 2026']) {
      for (const e of employees) {
        const gross = e[9];
        const basic = Math.round(gross * 0.55);
        const hra = Math.round(gross * 0.25);
        const allowances = gross - basic - hra;
        const pf = Math.round(basic * 0.12);
        const tax = gross > 55000 ? Math.round(gross * 0.06) : 200;
        const net = gross - pf - tax;
        payStmt.run(`pay-${payIdx++}`, e[0], monthLabel, basic, hra, allowances, pf, tax, net, 'Processed');
      }
    }

    // Announcements
    const announcements: Array<[string, string, string, string, string, string, string]> = [
      ['ann-01', 'FSSAI Quarterly Hygiene & Traceability Audit — Dec 18', 'All Production, Quality Control, and Warehouse teams must ensure FEFO batch labels and allergen cleaning logs are updated 48 hours prior to audit.', 'All Departments', '2026-12-07', 'Vikram Deshmukh', 'Important'],
      ['ann-02', 'New Packaging Film Roll Specification for Roasted Snacks', 'Procurement has onboarded moisture-barrier matte pouches for Salted Peanuts and Peri Peri Chana. Sealing jaws to be set at 142°C.', 'Production', '2026-12-05', 'Priya Kulkarni', 'Important'],
      ['ann-03', 'Winter Potato Harvest Arrivals from Manchar Belt', 'Low-sugar chipping potatoes have arrived in Cold Store A. QC moisture tests confirm <1.8% reducing sugars.', 'Procurement and Supply Chain', '2026-12-04', 'Kavita Bhosale', 'General'],
      ['ann-04', 'November Salary Demo Slips Available in Employee Portal', 'Employees can review November 2026 payslip breakdown and submit any attendance regularization before the 12th.', 'All Departments', '2026-12-02', 'Ananya Sawant', 'General'],
      ['ann-05', 'Pune & Pimpri Route Dispatch Cutoff Moved to 06:30 AM', 'To improve on-time distributor deliveries across Wakad, Baner, and Kothrud, morning loading bays close at 06:15 AM sharp.', 'Inventory and Warehouse', '2026-12-01', 'Siddharth Patil', 'General'],
    ];
    const annStmt = db.prepare(
      `INSERT INTO announcements (id, title, body, department, published_date, author, priority, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const a of announcements) annStmt.run(...a);

    // Suppliers
    const suppliers: Array<[string, string, string, string, string, string, string, number, number, number, string | null]> = [
      ['sup-01', 'SUP-001', 'Sahyadri Agro Farms', 'Pune, Maharashtra, India', 'Produce (Potatoes & Corn)', 'Dattatray Wagh', '+91 XXXXX XXXXX', 96.4, 4.8, 72000, '2026-12-18'],
      ['sup-02', 'SUP-002', 'Deccan Roller Flour Mills', 'Pune, Maharashtra, India', 'Flour & Grains', 'Suresh Kulkarni', '+91 XXXXX XXXXX', 93.2, 4.6, 114000, '2026-12-04'],
      ['sup-03', 'SUP-003', 'Konkan Edible Oils Ltd', 'Pune, Maharashtra, India', 'Cooking Oils', 'Prakash Naik', '+91 XXXXX XXXXX', 91.5, 4.5, 148000, '2026-12-20'],
      ['sup-04', 'SUP-004', 'Kolhapur Spice & Seasoning Co', 'Kolhapur, Maharashtra, India', 'Spices, Salt & Seasonings', 'Nitin Patil', '+91 XXXXX XXXXX', 94.8, 4.7, 38500, '2026-12-15'],
      ['sup-05', 'SUP-005', 'Gokul Dairy & Ingredients', 'Pune, Maharashtra, India', 'Butter, Cocoa & Coconut', 'Mahesh Deshpande', '+91 XXXXX XXXXX', 89.0, 4.4, 62000, '2026-12-14'],
      ['sup-06', 'SUP-006', 'Solapur Pulses & Groundnut Traders', 'Solapur, Maharashtra, India', 'Peanuts & Chana', 'Vilas Shinde', '+91 XXXXX XXXXX', 92.7, 4.6, 54000, '2026-12-19'],
      ['sup-07', 'SUP-007', 'Pune Flexipack & Cartons', 'Pune, Maharashtra, India', 'Packaging Film & Cartons', 'Harshal Joshi', '+91 XXXXX XXXXX', 95.1, 4.7, 86000, '2026-12-02'],
    ];
    const supStmt = db.prepare(
      `INSERT INTO suppliers (id, supplier_code, name, city, category, contact_person, phone, on_time_rate_pct, quality_rating, payable_balance, payment_due_date, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const s of suppliers) supStmt.run(...s);

    // 17 Raw Materials (text-only, NO images)
    const rawMaterials: Array<[string, string, string, string, string, number, number, number, number, string, string, string]> = [
      ['rm-01', 'RM-POT', 'Fresh Chipping Potatoes (LR Grade)', 'Produce', 'kg', 1850, 1805, 1200, 24.5, 'sup-01', '2026-12-06', 'Cold Store A'],
      ['rm-02', 'RM-WFL', 'Refined Wheat Flour (Maida)', 'Flour & Grains', 'kg', 1420, 1420, 900, 38.0, 'sup-02', '2026-12-04', 'Dry Silo B1'],
      ['rm-03', 'RM-BFL', 'Gram Flour (Besan)', 'Flour & Grains', 'kg', 420, 420, 500, 74.0, 'sup-02', '2026-12-02', 'Dry Silo B2'],
      ['rm-04', 'RM-RFL', 'Fine Rice Flour', 'Flour & Grains', 'kg', 680, 680, 350, 46.0, 'sup-02', '2026-12-05', 'Dry Silo B2'],
      ['rm-05', 'RM-OIL', 'Refined Sunflower & Palmolein Cooking Oil', 'Oils & Dairy', 'L', 1120, 1120, 800, 134.0, 'sup-03', '2026-12-07', 'Oil Tank Farm'],
      ['rm-06', 'RM-SUG', 'Pulverized Cane Sugar', 'Spices & Sweeteners', 'kg', 940, 940, 500, 42.0, 'sup-04', '2026-12-03', 'Dry Store C1'],
      ['rm-07', 'RM-SLT', 'Vacuum Iodized Fine Salt', 'Spices & Sweeteners', 'kg', 560, 560, 250, 16.5, 'sup-04', '2026-12-01', 'Dry Store C1'],
      ['rm-08', 'RM-MAS', 'Indian Masala & Tangy Tomato Seasonings', 'Spices & Sweeteners', 'kg', 165, 165, 180, 310.0, 'sup-04', '2026-12-02', 'Spice Vault C2'],
      ['rm-09', 'RM-PER', 'Peri Peri & Cream Onion Seasoning Blend', 'Spices & Sweeteners', 'kg', 142, 142, 120, 385.0, 'sup-04', '2026-12-05', 'Spice Vault C2'],
      ['rm-10', 'RM-BUT', 'Cultured Unsalted Table Butter', 'Oils & Dairy', 'kg', 210, 210, 160, 520.0, 'sup-05', '2026-12-06', 'Chiller D1'],
      ['rm-11', 'RM-COC', 'Dutch-Process Cocoa Powder', 'Oils & Dairy', 'kg', 95, 95, 110, 640.0, 'sup-05', '2026-11-28', 'Chiller D1'],
      ['rm-12', 'RM-CNT', 'Desiccated Coconut Powder', 'Oils & Dairy', 'kg', 240, 240, 140, 235.0, 'sup-05', '2026-12-04', 'Dry Store C1'],
      ['rm-13', 'RM-PNT', 'Raw Bold Groundnut Peanuts', 'Nuts & Pulses', 'kg', 760, 760, 450, 118.0, 'sup-06', '2026-12-05', 'Dry Store C3'],
      ['rm-14', 'RM-CHN', 'Whole Roasted Bengal Gram (Chana)', 'Nuts & Pulses', 'kg', 590, 590, 350, 92.0, 'sup-06', '2026-12-04', 'Dry Store C3'],
      ['rm-15', 'RM-CRN', 'Premium Sweet Corn Kernels', 'Produce', 'kg', 480, 480, 300, 68.0, 'sup-01', '2026-12-06', 'Cold Store A'],
      ['rm-16', 'RM-FLM', 'Metallized BOPP Packaging Film Rolls', 'Packaging', 'rolls', 34, 34, 40, 3850.0, 'sup-07', '2026-12-01', 'Packaging Bay E1'],
      ['rm-17', 'RM-CTN', '5-Ply Corrugated Master Dispatch Cartons', 'Packaging', 'cartons', 620, 620, 400, 36.0, 'sup-07', '2026-12-06', 'Packaging Bay E2'],
    ];
    const rmStmt = db.prepare(
      `INSERT INTO raw_materials (id, code, name, category, unit, current_stock, physical_audit_stock, min_stock, unit_cost, supplier_id, last_restocked, storage_zone, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const r of rawMaterials) rmStmt.run(...r);

    // 20 Finished Products across 4 exact categories
    const products: Array<[string, string, string, ProductCategory, number, string]> = [
      // Potato Chips (5)
      ['prod-01', 'NV-PC-01', 'Classic Salted Chips', 'Potato Chips', 120, 'Crisp golden potato slices lightly dusted with fine iodized salt'],
      ['prod-02', 'NV-PC-02', 'Masala Chips', 'Potato Chips', 120, 'Spiced Maharashtrian masala blend on kettle-crisp potato chips'],
      ['prod-03', 'NV-PC-03', 'Cream & Onion Chips', 'Potato Chips', 120, 'Savory herb, roasted onion, and cultured cream seasoning'],
      ['prod-04', 'NV-PC-04', 'Tomato Chips', 'Potato Chips', 120, 'Tangy sun-ripened tomato with sweet-spice finish'],
      ['prod-05', 'NV-PC-05', 'Peri Peri Chips', 'Potato Chips', 120, 'Fiery citrus chili and paprika peri peri seasoning'],
      // Biscuits and Cookies (5)
      ['prod-06', 'NV-BC-01', 'Glucose Biscuits', 'Biscuits and Cookies', 180, 'Light everyday energy biscuits baked golden brown'],
      ['prod-07', 'NV-BC-02', 'Butter Cookies', 'Biscuits and Cookies', 150, 'Rich cultured butter shortbread cookies with crisp edges'],
      ['prod-08', 'NV-BC-03', 'Chocolate Biscuits', 'Biscuits and Cookies', 150, 'Dutch-process dark cocoa baked biscuits'],
      ['prod-09', 'NV-BC-04', 'Vanilla Cream Biscuits', 'Biscuits and Cookies', 150, 'Crisp twin biscuits filled with smooth Madagascar vanilla creme'],
      ['prod-10', 'NV-BC-05', 'Coconut Biscuits', 'Biscuits and Cookies', 150, 'Toasted desiccated coconut crunch biscuits'],
      // Namkeen and Mixtures (5)
      ['prod-11', 'NV-NM-01', 'Aloo Bhujia', 'Namkeen and Mixtures', 150, 'Spiced potato and gram flour fine extruded sev'],
      ['prod-12', 'NV-NM-02', 'Khatta Meetha', 'Namkeen and Mixtures', 150, 'Sweet and tangy sev, boondi, peanuts, and crispy lentil mix'],
      ['prod-13', 'NV-NM-03', 'Spicy Mixture', 'Namkeen and Mixtures', 150, 'Bold chili-garlic sev, roasted peanuts, and curry leaf mixture'],
      ['prod-14', 'NV-NM-04', 'Plain Sev', 'Namkeen and Mixtures', 150, 'Classic crispy besan sev for snacking and chaat'],
      ['prod-15', 'NV-NM-05', 'Masala Boondi', 'Namkeen and Mixtures', 150, 'Crunchy spiced gram flour pearls seasoned with black salt & cumin'],
      // Roasted Snacks (5)
      ['prod-16', 'NV-RS-01', 'Salted Peanuts', 'Roasted Snacks', 180, 'Dry-roasted bold Solapur peanuts with light sea salt'],
      ['prod-17', 'NV-RS-02', 'Masala Peanuts', 'Roasted Snacks', 180, 'Spiced besan-crusted crunchy masala peanuts'],
      ['prod-18', 'NV-RS-03', 'Roasted Chana', 'Roasted Snacks', 180, 'High-protein dry-roasted Bengal gram lightly salted'],
      ['prod-19', 'NV-RS-04', 'Peri Peri Chana', 'Roasted Snacks', 180, 'Zesty peri peri dusted crunchy roasted chana'],
      ['prod-20', 'NV-RS-05', 'Masala Roasted Corn', 'Roasted Snacks', 150, 'Crunchy roasted corn kernels tossed in tangy Indian chaat masala'],
    ];

    const prodStmt = db.prepare(
      `INSERT INTO finished_products (id, product_code, name, category, shelf_life_days, flavor_profile, packaging_image_url, packaging_generated_at, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 1)`
    );
    for (const p of products) prodStmt.run(...p);

    // Multi-pack SKUs for every single one of the 20 products (2 sizes each = 40 SKUs, plus 3rd family pack on top sellers = 44 SKUs)
    const skuStmt = db.prepare(
      `INSERT INTO product_skus (id, product_id, sku_code, pack_size_label, pack_weight_grams, selling_price, manufacturing_cost, current_stock, physical_audit_stock, min_stock, last_sold_date, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const batchStmt = db.prepare(
      `INSERT INTO product_batches (id, batch_code, sku_id, work_order_id, manufacture_date, expiry_date, initial_qty, available_qty, unit_cost, qc_status, warehouse_zone, is_demo)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 1)`
    );

    const skuIdsByProd: Record<string, string[]> = {};
    let skuCounter = 1;
    let batchCounter = 1;

    for (let i = 0; i < products.length; i++) {
      const [prodId, prodCode, , category] = products[i];
      const packConfigs =
        category === 'Potato Chips'
          ? [
              { label: '50g', grams: 50, price: 20, cost: 11.4, min: 300 },
              { label: '115g', grams: 115, price: 45, cost: 25.2, min: 180 },
              ...(i < 2 ? [{ label: '200g Family', grams: 200, price: 78, cost: 43.0, min: 120 }] : []),
            ]
          : category === 'Biscuits and Cookies'
            ? [
                { label: '100g', grams: 100, price: 25, cost: 13.8, min: 280 },
                { label: '250g Family', grams: 250, price: 62, cost: 34.5, min: 150 },
                ...(i === 6 ? [{ label: '400g Tin Box', grams: 400, price: 115, cost: 64.0, min: 80 }] : []),
              ]
            : category === 'Namkeen and Mixtures'
              ? [
                  { label: '150g', grams: 150, price: 42, cost: 23.5, min: 220 },
                  { label: '400g', grams: 400, price: 108, cost: 60.5, min: 130 },
                  ...(i === 10 ? [{ label: '1kg Value', grams: 1000, price: 255, cost: 146.0, min: 60 }] : []),
                ]
              : [
                  { label: '80g', grams: 80, price: 30, cost: 16.4, min: 220 },
                  { label: '200g', grams: 200, price: 72, cost: 39.8, min: 140 },
                ];

      skuIdsByProd[prodId] = [];

      for (let j = 0; j < packConfigs.length; j++) {
        const cfg = packConfigs[j];
        const skuId = `sku-${String(skuCounter++).padStart(2, '0')}`;
        const skuCode = `${prodCode}-${cfg.label.split(' ')[0].toUpperCase()}`;

        // Deliberate realistic stock scenarios for demo evaluation:
        // - Masala Chips 50g low stock
        // - Coconut Biscuits 250g slow-moving (old unsold)
        // - Classic Salted Chips 50g slight audit variance (-12 packs)
        let stock = 420 + ((i * 73 + j * 119) % 480);
        let auditStock = stock;
        let lastSold = '2026-12-08';

        if (prodId === 'prod-02' && j === 0) {
          stock = 185; // Below min 300 -> triggers low stock alert
          auditStock = 185;
        }
        if (prodId === 'prod-10' && j === 1) {
          stock = 210;
          auditStock = 210;
          lastSold = '2026-10-12'; // 58 days unsold -> triggers old unsold alert
        }
        if (prodId === 'prod-01' && j === 0) {
          stock = 640;
          auditStock = 628; // -12 pack audit discrepancy
        }
        if (prodId === 'prod-17' && j === 0) {
          stock = 140; // Below min 220 -> low stock
          auditStock = 140;
        }

        skuStmt.run(
          skuId,
          prodId,
          skuCode,
          cfg.label,
          cfg.grams,
          cfg.price,
          cfg.cost,
          stock,
          auditStock,
          cfg.min,
          lastSold
        );
        skuIdsByProd[prodId].push(skuId);

        // Create 2 FEFO batches per SKU so stock total matches sum of approved batches
        const b1Qty = Math.round(stock * 0.42);
        const b2Qty = stock - b1Qty;
        const zone =
          category === 'Potato Chips'
            ? 'FG Zone A (Chips)'
            : category === 'Biscuits and Cookies'
              ? 'FG Zone B (Bakery)'
              : category === 'Namkeen and Mixtures'
                ? 'FG Zone C (Namkeen)'
                : 'FG Zone D (Roasted)';

        // Make two specific batches expire soon & one expired for real alert verification
        let b1Mfg = '2026-10-18';
        let b1Exp = '2027-02-15';
        let b1Qc = 'Approved';
        if (prodId === 'prod-03' && j === 0) {
          b1Mfg = '2026-08-20';
          b1Exp = '2026-12-18'; // Expiring in 9 days!
        } else if (prodId === 'prod-12' && j === 0) {
          b1Mfg = '2026-08-12';
          b1Exp = '2026-12-14'; // Expiring in 5 days!
        } else if (prodId === 'prod-15' && j === 1) {
          b1Mfg = '2026-07-05';
          b1Exp = '2026-12-04'; // Expired 5 days ago!
        }

        const b1Id = `bat-${String(batchCounter++).padStart(3, '0')}`;
        const b2Id = `bat-${String(batchCounter++).padStart(3, '0')}`;
        const cleanSkuSuffix = skuCode.replace(/^NV-/, '');
        batchStmt.run(
          b1Id,
          `B26-${cleanSkuSuffix}-A`,
          skuId,
          b1Mfg,
          b1Exp,
          b1Qty + 150,
          b1Qty,
          cfg.cost,
          b1Qc,
          zone
        );
        batchStmt.run(
          b2Id,
          `B26-${cleanSkuSuffix}-B`,
          skuId,
          '2026-11-28',
          '2027-04-28',
          b2Qty + 100,
          b2Qty,
          cfg.cost,
          'Approved',
          zone
        );
      }
    }

    // Add one extra Quarantined batch for QC inspection failure demonstration
    batchStmt.run(
      'bat-901',
      'B26-PC0550-Q1',
      skuIdsByProd['prod-05'][0],
      '2026-12-07',
      '2027-04-06',
      350,
      350,
      11.4,
      'Quarantined',
      'QC Hold Bay'
    );
    batchStmt.run(
      'bat-902',
      'B26-BC0210-Q2',
      skuIdsByProd['prod-07'][0],
      '2026-12-08',
      '2027-05-07',
      280,
      280,
      13.8,
      'Pending',
      'QC Hold Bay'
    );

    // Bill of Materials (BOM) per 100 kg finished weight
    const bomRows: Array<[string, string, number]> = [
      // Potato Chips
      ['prod-01', 'rm-01', 280], ['prod-01', 'rm-05', 34], ['prod-01', 'rm-07', 2.2], ['prod-01', 'rm-16', 0.8],
      ['prod-02', 'rm-01', 275], ['prod-02', 'rm-05', 34], ['prod-02', 'rm-08', 6.5], ['prod-02', 'rm-16', 0.8],
      ['prod-03', 'rm-01', 275], ['prod-03', 'rm-05', 34], ['prod-03', 'rm-09', 6.2], ['prod-03', 'rm-16', 0.8],
      ['prod-04', 'rm-01', 275], ['prod-04', 'rm-05', 34], ['prod-04', 'rm-08', 7.0], ['prod-04', 'rm-16', 0.8],
      ['prod-05', 'rm-01', 275], ['prod-05', 'rm-05', 34], ['prod-05', 'rm-09', 6.8], ['prod-05', 'rm-16', 0.8],
      // Biscuits & Cookies
      ['prod-06', 'rm-02', 64], ['prod-06', 'rm-06', 24], ['prod-06', 'rm-05', 14], ['prod-06', 'rm-16', 0.6],
      ['prod-07', 'rm-02', 56], ['prod-07', 'rm-10', 22], ['prod-07', 'rm-06', 20], ['prod-07', 'rm-16', 0.6],
      ['prod-08', 'rm-02', 55], ['prod-08', 'rm-11', 9], ['prod-08', 'rm-06', 24], ['prod-08', 'rm-10', 14],
      ['prod-09', 'rm-02', 54], ['prod-09', 'rm-06', 28], ['prod-09', 'rm-10', 16], ['prod-09', 'rm-16', 0.6],
      ['prod-10', 'rm-02', 52], ['prod-10', 'rm-12', 18], ['prod-10', 'rm-06', 22], ['prod-10', 'rm-10', 12],
      // Namkeen & Mixtures
      ['prod-11', 'rm-03', 48], ['prod-11', 'rm-01', 42], ['prod-11', 'rm-05', 30], ['prod-11', 'rm-08', 4.5],
      ['prod-12', 'rm-03', 40], ['prod-12', 'rm-04', 18], ['prod-12', 'rm-13', 14], ['prod-12', 'rm-06', 12], ['prod-12', 'rm-05', 26],
      ['prod-13', 'rm-03', 44], ['prod-13', 'rm-13', 20], ['prod-13', 'rm-05', 28], ['prod-13', 'rm-08', 5.5],
      ['prod-14', 'rm-03', 68], ['prod-14', 'rm-05', 28], ['prod-14', 'rm-07', 2.4], ['prod-14', 'rm-16', 0.6],
      ['prod-15', 'rm-03', 66], ['prod-15', 'rm-05', 30], ['prod-15', 'rm-08', 4.2], ['prod-15', 'rm-16', 0.6],
      // Roasted Snacks
      ['prod-16', 'rm-13', 96], ['prod-16', 'rm-07', 3.0], ['prod-16', 'rm-16', 0.5],
      ['prod-17', 'rm-13', 76], ['prod-17', 'rm-03', 16], ['prod-17', 'rm-08', 5.5], ['prod-17', 'rm-05', 8],
      ['prod-18', 'rm-14', 96], ['prod-18', 'rm-07', 2.6], ['prod-18', 'rm-16', 0.5],
      ['prod-19', 'rm-14', 92], ['prod-19', 'rm-09', 6.0], ['prod-19', 'rm-16', 0.5],
      ['prod-20', 'rm-15', 90], ['prod-20', 'rm-08', 5.4], ['prod-20', 'rm-05', 5.0], ['prod-20', 'rm-16', 0.5],
    ];
    const bomStmt = db.prepare(
      `INSERT INTO bom_items (id, product_id, raw_material_id, qty_per_100kg) VALUES (?, ?, ?, ?)`
    );
    bomRows.forEach((row, idx) => bomStmt.run(`bom-${idx + 1}`, row[0], row[1], row[2]));

    // Work Orders (WIP + Completed + Delayed)
    const workOrders: Array<[string, string, string, number, number, number, number, string, string, string, string, string | null]> = [
      ['wo-01', 'WO-2026-401', skuIdsByProd['prod-01'][0], 1800, 1765, 35, 1.9, 'Completed', '2026-12-05', '2026-12-06', 'Priya Kulkarni', null],
      ['wo-02', 'WO-2026-402', skuIdsByProd['prod-02'][0], 2000, 1180, 42, 3.4, 'Seasoning & Blending', '2026-12-08', '2026-12-10', 'Priya Kulkarni', null],
      ['wo-03', 'WO-2026-403', skuIdsByProd['prod-07'][0], 1500, 920, 26, 2.7, 'Cooling & QC', '2026-12-08', '2026-12-09', 'Neha Chavan', null],
      ['wo-04', 'WO-2026-404', skuIdsByProd['prod-11'][0], 1200, 740, 28, 3.6, 'Packaging', '2026-12-07', '2026-12-09', 'Priya Kulkarni', null],
      ['wo-05', 'WO-2026-405', skuIdsByProd['prod-08'][0], 1400, 310, 14, 4.3, 'Delayed', '2026-12-06', '2026-12-08', 'Neha Chavan', 'Dutch-Process Cocoa Powder stock below batch requirement (95 kg available vs 115 kg needed).'],
      ['wo-06', 'WO-2026-406', skuIdsByProd['prod-17'][0], 1600, 620, 19, 3.0, 'Frying / Baking', '2026-12-09', '2026-12-11', 'Omkar Shinde', null],
      ['wo-07', 'WO-2026-407', skuIdsByProd['prod-20'][0], 1000, 0, 0, 0, 'Planned', '2026-12-11', '2026-12-12', 'Priya Kulkarni', null],
      ['wo-08', 'WO-2026-408', skuIdsByProd['prod-04'][1], 900, 882, 18, 2.0, 'Completed', '2026-12-03', '2026-12-04', 'Priya Kulkarni', null],
    ];
    const woStmt = db.prepare(
      `INSERT INTO work_orders (id, order_number, sku_id, planned_qty, produced_qty, wastage_qty, wastage_pct, stage, scheduled_start, scheduled_end, supervisor_name, material_shortage_note, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const w of workOrders) woStmt.run(...w);

    // Quality Control Inspections
    const qcInspections: Array<[string, string, string, string, string, number, number, number, number, number, string, string]> = [
      ['qc-01', 'QC-2026-301', 'bat-002', 'Meera Joshi', '2026-12-05', 1.8, 94, 1, 1, 1.9, 'Approved', 'Uniform golden colour, crisp texture, nitrogen flush verified at 98.4%.'],
      ['qc-02', 'QC-2026-302', 'bat-008', 'Meera Joshi', '2026-12-06', 1.9, 91, 1, 1, 2.4, 'Approved', 'Masala seasoning dispersion meets target spec.'],
      ['qc-03', 'QC-2026-303', 'bat-901', 'Rajeshwar Pawar', '2026-12-07', 3.7, 71, 0, 1, 6.1, 'Rejected', 'Moisture exceeded 2.5% limit and nitrogen seal leak detected on 4/20 sample pouches.'],
      ['qc-04', 'QC-2026-304', 'bat-902', 'Meera Joshi', '2026-12-08', 2.8, 84, 1, 1, 5.2, 'Hold', 'Edge breakage above 4.5% wastage threshold; awaiting packaging line sign-off.'],
      ['qc-05', 'QC-2026-305', 'bat-026', 'Rajeshwar Pawar', '2026-12-04', 2.1, 93, 1, 1, 2.1, 'Approved', 'Aloo Bhujia oil absorption within 26% ceiling.'],
      ['qc-06', 'QC-2026-306', 'bat-038', 'Meera Joshi', '2026-12-06', 1.6, 95, 1, 1, 1.5, 'Approved', 'Salted Peanuts aflatoxin screen clear; roast profile optimal.'],
    ];
    const qcStmt = db.prepare(
      `INSERT INTO quality_inspections (id, inspection_code, batch_id, inspected_by, inspection_date, moisture_pct, crispness_score, packaging_seal_ok, hygiene_pass, wastage_pct, result, remarks, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const q of qcInspections) qcStmt.run(...q);

    // Customers (Pune & Maharashtra)
    const customers: Array<[string, string, string, string, string, string, string, string, number, number, string]> = [
      ['cust-01', 'CUST-01', 'Deccan Fresh Mart Pvt Ltd', 'Supermarket Chain', 'Pune, Maharashtra, India', 'Rohan Phadke', '+91 XXXXX XXXXX', 'buying@deccanfresh.example', 500000, 62400, '2026-12-07'],
      ['cust-02', 'CUST-02', 'Sahyadri Supermart Distributors', 'Regional Distributor', 'Pune, Maharashtra, India', 'Sanjay Gadgil', '+91 XXXXX XXXXX', 'orders@sahyadrisuper.example', 650000, 128500, '2026-12-04'],
      ['cust-03', 'CUST-03', 'Peshwa Wholesale Agencies', 'Wholesale Kirana', 'Pune, Maharashtra, India', 'Amitabh Patwardhan', '+91 XXXXX XXXXX', 'peshwa.agencies@example.com', 400000, 0, '2026-12-08'],
      ['cust-04', 'CUST-04', 'Western Ghats Retail Chain', 'Supermarket Chain', 'Nashik, Maharashtra, India', 'Deepali Deshmukh', '+91 XXXXX XXXXX', 'supply@westernghatsretail.example', 550000, 84000, '2026-12-06'],
      ['cust-05', 'CUST-05', 'Kolhapur Mahalaxmi Traders', 'Regional Distributor', 'Kolhapur, Maharashtra, India', 'Ganesh Chougule', '+91 XXXXX XXXXX', 'mahalaxmi.traders@example.com', 450000, 48000, '2026-12-02'],
      ['cust-06', 'CUST-06', 'Hinjewadi TechPark Canteens', 'Institutional Buyer', 'Pune, Maharashtra, India', 'Swati Marathe', '+91 XXXXX XXXXX', 'procurement@techparkfood.example', 300000, 29400, '2026-12-05'],
      ['cust-07', 'CUST-07', 'Satara Agro & Kirana Hub', 'Wholesale Kirana', 'Satara, Maharashtra, India', 'Pravin Jagtap', '+91 XXXXX XXXXX', 'satara.hub@example.com', 350000, 0, '2026-11-26'],
      ['cust-08', 'CUST-08', 'Navi Mumbai Express Grocers', 'Supermarket Chain', 'Navi Mumbai, Maharashtra, India', 'Kunal Rane', '+91 XXXXX XXXXX', 'ops@nmexpressgrocers.example', 700000, 96000, '2026-12-08'],
    ];
    const custStmt = db.prepare(
      `INSERT INTO customers (id, customer_code, name, segment, city, contact_person, phone, email, credit_limit, outstanding_balance, last_order_date, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const c of customers) custStmt.run(...c);

    // 14 Sales Orders spanning Sep, Oct, Nov, Dec 2026 (real historical series for charts & AI forecasting!)
    const ordersSeed: Array<{
      id: string;
      num: string;
      custId: string;
      orderDate: string;
      dueDate: string;
      deliveryDate: string | null;
      status: SalesOrder['status'];
      cashRatio: number;
      vehicle: string | null;
      route: string;
      lines: Array<{ prodId: string; skuIdx: number; qty: number }>;
    }> = [
      { id: 'so-01', num: 'SO-2026-0901', custId: 'cust-01', orderDate: '2026-09-08', dueDate: '2026-09-23', deliveryDate: '2026-09-10', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'Pune West', lines: [{ prodId: 'prod-01', skuIdx: 0, qty: 1850 }, { prodId: 'prod-02', skuIdx: 0, qty: 1650 }, { prodId: 'prod-07', skuIdx: 0, qty: 1150 }] },
      { id: 'so-02', num: 'SO-2026-0902', custId: 'cust-02', orderDate: '2026-09-19', dueDate: '2026-10-04', deliveryDate: '2026-09-21', status: 'Delivered', cashRatio: 1, vehicle: 'MH-14-XX-XXXX', route: 'Pimpri-Chinchwad', lines: [{ prodId: 'prod-11', skuIdx: 0, qty: 1400 }, { prodId: 'prod-12', skuIdx: 0, qty: 1100 }, { prodId: 'prod-16', skuIdx: 0, qty: 1300 }] },
      { id: 'so-03', num: 'SO-2026-0903', custId: 'cust-03', orderDate: '2026-09-26', dueDate: '2026-10-11', deliveryDate: '2026-09-28', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'Pune Central', lines: [{ prodId: 'prod-06', skuIdx: 0, qty: 2100 }, { prodId: 'prod-14', skuIdx: 0, qty: 1200 }, { prodId: 'prod-18', skuIdx: 0, qty: 1450 }] },
      { id: 'so-04', num: 'SO-2026-1001', custId: 'cust-04', orderDate: '2026-10-06', dueDate: '2026-10-21', deliveryDate: '2026-10-09', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'Pune-Nashik Hwy', lines: [{ prodId: 'prod-03', skuIdx: 0, qty: 1700 }, { prodId: 'prod-05', skuIdx: 0, qty: 1500 }, { prodId: 'prod-09', skuIdx: 0, qty: 1250 }, { prodId: 'prod-19', skuIdx: 0, qty: 1100 }] },
      { id: 'so-05', num: 'SO-2026-1002', custId: 'cust-08', orderDate: '2026-10-15', dueDate: '2026-10-30', deliveryDate: '2026-10-18', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'Mumbai Expressway', lines: [{ prodId: 'prod-01', skuIdx: 1, qty: 1400 }, { prodId: 'prod-07', skuIdx: 1, qty: 950 }, { prodId: 'prod-11', skuIdx: 1, qty: 800 }, { prodId: 'prod-20', skuIdx: 0, qty: 1300 }] },
      { id: 'so-06', num: 'SO-2026-1003', custId: 'cust-05', orderDate: '2026-10-24', dueDate: '2026-11-08', deliveryDate: '2026-10-27', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'NH48 Satara-Kolhapur', lines: [{ prodId: 'prod-02', skuIdx: 1, qty: 1300 }, { prodId: 'prod-13', skuIdx: 0, qty: 1450 }, { prodId: 'prod-17', skuIdx: 0, qty: 1350 }] },
      { id: 'so-07', num: 'SO-2026-1101', custId: 'cust-02', orderDate: '2026-11-05', dueDate: '2026-11-20', deliveryDate: '2026-11-07', status: 'Delivered', cashRatio: 0.45, vehicle: 'MH-14-XX-XXXX', route: 'Pimpri-Chinchwad', lines: [{ prodId: 'prod-01', skuIdx: 0, qty: 2400 }, { prodId: 'prod-02', skuIdx: 0, qty: 2200 }, { prodId: 'prod-08', skuIdx: 0, qty: 1400 }, { prodId: 'prod-11', skuIdx: 0, qty: 1700 }] },
      { id: 'so-08', num: 'SO-2026-1102', custId: 'cust-01', orderDate: '2026-11-12', dueDate: '2026-11-27', deliveryDate: '2026-11-14', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'Pune West', lines: [{ prodId: 'prod-04', skuIdx: 0, qty: 1900 }, { prodId: 'prod-06', skuIdx: 1, qty: 1050 }, { prodId: 'prod-15', skuIdx: 0, qty: 1300 }, { prodId: 'prod-16', skuIdx: 1, qty: 780 }] },
      { id: 'so-09', num: 'SO-2026-1103', custId: 'cust-06', orderDate: '2026-11-19', dueDate: '2026-12-03', deliveryDate: '2026-11-21', status: 'Delivered', cashRatio: 0.4, vehicle: 'MH-12-XX-XXXX', route: 'Hinjewadi IT Corridor', lines: [{ prodId: 'prod-05', skuIdx: 0, qty: 1400 }, { prodId: 'prod-18', skuIdx: 0, qty: 1200 }, { prodId: 'prod-20', skuIdx: 0, qty: 1050 }] },
      { id: 'so-10', num: 'SO-2026-1104', custId: 'cust-07', orderDate: '2026-11-26', dueDate: '2026-12-11', deliveryDate: '2026-11-29', status: 'Delivered', cashRatio: 1, vehicle: 'MH-12-XX-XXXX', route: 'NH48 Satara-Kolhapur', lines: [{ prodId: 'prod-06', skuIdx: 0, qty: 2300 }, { prodId: 'prod-12', skuIdx: 1, qty: 650 }, { prodId: 'prod-14', skuIdx: 0, qty: 1150 }] },
      { id: 'so-11', num: 'SO-2026-1201', custId: 'cust-04', orderDate: '2026-12-02', dueDate: '2026-12-17', deliveryDate: '2026-12-04', status: 'Delivered', cashRatio: 0.5, vehicle: 'MH-12-XX-XXXX', route: 'Pune-Nashik Hwy', lines: [{ prodId: 'prod-01', skuIdx: 1, qty: 1350 }, { prodId: 'prod-07', skuIdx: 1, qty: 920 }, { prodId: 'prod-13', skuIdx: 1, qty: 720 }] },
      { id: 'so-12', num: 'SO-2026-1202', custId: 'cust-05', orderDate: '2026-12-04', dueDate: '2026-12-19', deliveryDate: null, status: 'Delayed', cashRatio: 0.3, vehicle: 'MH-12-XX-XXXX', route: 'NH48 Satara-Kolhapur', lines: [{ prodId: 'prod-02', skuIdx: 0, qty: 1500 }, { prodId: 'prod-11', skuIdx: 0, qty: 1200 }, { prodId: 'prod-17', skuIdx: 0, qty: 950 }] },
      { id: 'so-13', num: 'SO-2026-1203', custId: 'cust-08', orderDate: '2026-12-06', dueDate: '2026-12-21', deliveryDate: null, status: 'Pending', cashRatio: 0, vehicle: 'MH-12-XX-XXXX', route: 'Mumbai Expressway', lines: [{ prodId: 'prod-03', skuIdx: 1, qty: 1000 }, { prodId: 'prod-09', skuIdx: 1, qty: 780 }, { prodId: 'prod-19', skuIdx: 1, qty: 650 }] },
      { id: 'so-14', num: 'SO-2026-1204', custId: 'cust-01', orderDate: '2026-12-08', dueDate: '2026-12-23', deliveryDate: null, status: 'Dispatched', cashRatio: 0.55, vehicle: 'MH-12-XX-XXXX', route: 'Pune West', lines: [{ prodId: 'prod-01', skuIdx: 0, qty: 1700 }, { prodId: 'prod-04', skuIdx: 0, qty: 1250 }, { prodId: 'prod-16', skuIdx: 0, qty: 1150 }, { prodId: 'prod-20', skuIdx: 1, qty: 600 }] },
    ];

    const skuLookup = db.prepare('SELECT id, sku_code, selling_price, manufacturing_cost FROM product_skus WHERE id = ?');
    const soStmt = db.prepare(
      `INSERT INTO sales_orders (id, order_number, customer_id, order_date, due_date, delivery_date, status, total_revenue, total_cogs, cash_received, payment_status, dispatch_vehicle, route_zone, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const soiStmt = db.prepare(
      `INSERT INTO sales_order_items (id, order_id, sku_id, quantity, unit_price, unit_cost, allocated_batch_code)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    let soiIdx = 1;
    for (const o of ordersSeed) {
      let rev = 0;
      let cogs = 0;
      const preparedItems: Array<{ skuId: string; qty: number; price: number; cost: number; batchCode: string }> = [];
      for (const line of o.lines) {
        const skuId = skuIdsByProd[line.prodId][line.skuIdx] ?? skuIdsByProd[line.prodId][0];
        const skuRow = skuLookup.get(skuId) as { id: string; sku_code: string; selling_price: number; manufacturing_cost: number };
        rev += line.qty * skuRow.selling_price;
        cogs += line.qty * skuRow.manufacturing_cost;
        const firstBatch = db
          .prepare('SELECT batch_code FROM product_batches WHERE sku_id = ? ORDER BY expiry_date ASC LIMIT 1')
          .get(skuId) as { batch_code: string } | undefined;
        preparedItems.push({
          skuId,
          qty: line.qty,
          price: skuRow.selling_price,
          cost: skuRow.manufacturing_cost,
          batchCode: firstBatch?.batch_code ?? 'B26-FEFO',
        });
      }
      rev = Math.round(rev * 100) / 100;
      cogs = Math.round(cogs * 100) / 100;
      const cash = Math.round(rev * o.cashRatio * 100) / 100;
      const paymentStatus =
        cash >= rev
          ? 'Paid'
          : o.dueDate < TODAY_ISO
            ? 'Overdue'
            : cash > 0
              ? 'Partial'
              : 'Unpaid';

      soStmt.run(
        o.id,
        o.num,
        o.custId,
        o.orderDate,
        o.dueDate,
        o.deliveryDate,
        o.status,
        rev,
        cogs,
        cash,
        paymentStatus,
        o.vehicle,
        o.route
      );
      for (const pi of preparedItems) {
        soiStmt.run(`soi-${soiIdx++}`, o.id, pi.skuId, pi.qty, pi.price, pi.cost, pi.batchCode);
      }
    }

    // Purchase Orders
    const purchaseOrders: Array<[string, string, string, string, number, string, number, string, string, string, string]> = [
      ['po-01', 'PO-2026-801', 'sup-01', 'rm-01', 2500, 'kg', 24.5, '2026-12-02', '2026-12-06', 'Received', 'Paid'],
      ['po-02', 'PO-2026-802', 'sup-02', 'rm-02', 1800, 'kg', 38.0, '2026-11-24', '2026-12-01', 'Received', 'Overdue'],
      ['po-03', 'PO-2026-803', 'sup-03', 'rm-05', 1000, 'L', 134.0, '2026-12-03', '2026-12-07', 'Received', 'Pending'],
      ['po-04', 'PO-2026-804', 'sup-04', 'rm-08', 220, 'kg', 310.0, '2026-12-06', '2026-12-10', 'Ordered', 'Pending'],
      ['po-05', 'PO-2026-805', 'sup-05', 'rm-11', 150, 'kg', 640.0, '2026-12-04', '2026-12-08', 'Delayed', 'Pending'],
      ['po-06', 'PO-2026-806', 'sup-07', 'rm-16', 25, 'rolls', 3850.0, '2026-11-18', '2026-11-26', 'Received', 'Overdue'],
      ['po-07', 'PO-2026-807', 'sup-06', 'rm-13', 900, 'kg', 118.0, '2026-12-05', '2026-12-11', 'Ordered', 'Pending'],
    ];
    const poStmt = db.prepare(
      `INSERT INTO purchase_orders (id, po_number, supplier_id, raw_material_id, quantity, unit, unit_cost, total_amount, order_date, expected_date, status, payment_status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const po of purchaseOrders) {
      poStmt.run(po[0], po[1], po[2], po[3], po[4], po[5], po[6], Math.round(po[4] * po[6] * 100) / 100, po[7], po[8], po[9], po[10]);
    }

    // Department Budgets & Financial Expenses (for current quarter / Dec 2026)
    const budgets: Array<[string, number]> = [
      ['Administration', 180000],
      ['Production', 240000],
      ['Quality Control', 95000],
      ['Inventory and Warehouse', 135000],
      ['Sales and Marketing', 145000],
      ['Finance and Accounts', 85000],
      ['Procurement and Supply Chain', 90000],
    ];
    const budStmt = db.prepare('INSERT INTO department_budgets (department, monthly_budget) VALUES (?, ?)');
    for (const b of budgets) budStmt.run(...b);

    const expenses: Array<[string, string, string, string, string, string, number, string]> = [
      ['exp-01', 'EXP-2612-01', '2026-12-01', 'Production', 'Utilities & Power', 'Pune Plant 3-Phase Industrial Electricity Bill', 92400, 'Paid'],
      ['exp-02', 'EXP-2612-02', '2026-12-02', 'Production', 'Machine Maintenance', 'Emergency Fryer Heat-Exchanger Overhaul & Bearings', 158000, 'Paid'],
      ['exp-03', 'EXP-2612-03', '2026-12-03', 'Inventory and Warehouse', 'Logistics & Diesel', 'Pune-Nashik-Kolhapur Fleet Diesel & Fastag Settlement', 64500, 'Paid'],
      ['exp-04', 'EXP-2612-04', '2026-12-04', 'Quality Control', 'Facility & Compliance', 'FSSAI External Microbiology & Oil Peroxide Lab Testing', 28500, 'Paid'],
      ['exp-05', 'EXP-2612-05', '2026-12-05', 'Sales and Marketing', 'Marketing & Trade', 'Pune Supermarket Display Stands & Retail Margins', 74000, 'Paid'],
      ['exp-06', 'EXP-2612-06', '2026-12-05', 'Administration', 'Facility & Compliance', 'Plant Water Charges, Security & Housekeeping Contract', 52000, 'Paid'],
      ['exp-07', 'EXP-2612-07', '2026-12-06', 'Inventory and Warehouse', 'Packaging Overhead', 'Nitrogen Gas Cylinders & Stretch Wrap Consumables', 36800, 'Paid'],
      ['exp-08', 'EXP-2612-08', '2026-12-07', 'Finance and Accounts', 'Facility & Compliance', 'GST Filing, Statutory Audit Retainer & Bank Charges', 24000, 'Paid'],
      ['exp-09', 'EXP-2612-09', '2026-12-07', 'Procurement and Supply Chain', 'Logistics & Diesel', 'Inbound Weighbridge & Cold-Chain Freight', 41200, 'Pending'],
      ['exp-10', 'EXP-2612-10', '2026-12-08', 'Production', 'Utilities & Power', 'PNG Industrial Cooking Gas & Boiler Fuel', 38500, 'Pending'],
      ['exp-11', 'EXP-2612-11', '2026-12-01', 'Administration', 'Payroll', 'Monthly Plant & Staff Payroll Disbursement (Summary)', 168000, 'Paid'],
    ];
    const expStmt = db.prepare(
      `INSERT INTO financial_expenses (id, expense_code, date, department, category, description, amount, payment_status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const ex of expenses) expStmt.run(...ex);

    // Warehouse Dispatches
    const dispatches: Array<[string, string, string, string, string, string, string, string, string]> = [
      ['dsp-01', 'DSP-2612-01', 'so-14', 'Pune West Corridor', 'MH-12-XX-XXXX', 'Ramesh Yadav', 'Dispatch Bay 1', '2026-12-09', 'In Transit'],
      ['dsp-02', 'DSP-2612-02', 'so-12', 'NH48 Satara-Kolhapur', 'MH-12-XX-XXXX', 'Santosh Kale', 'Dispatch Bay 2', '2026-12-07', 'Delayed'],
      ['dsp-03', 'DSP-2612-03', 'so-13', 'Mumbai Expressway', 'MH-12-XX-XXXX', 'Deepak Bhosale', 'Dispatch Bay 1', '2026-12-10', 'Scheduled'],
      ['dsp-04', 'DSP-2612-04', 'so-11', 'Pune-Nashik Highway', 'MH-12-XX-XXXX', 'Santosh Kale', 'Dispatch Bay 2', '2026-12-04', 'Delivered'],
    ];
    const dspStmt = db.prepare(
      `INSERT INTO warehouse_dispatches (id, dispatch_code, sales_order_id, route, vehicle_number, driver_name, warehouse_zone, scheduled_date, status, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const d of dispatches) dspStmt.run(...d);

    // Stock Movements History
    const movements: Array<[string, string, string, string, string, number, number, string, string, string]> = [
      ['mov-01', 'raw_material', 'rm-01', 'Fresh Chipping Potatoes (LR Grade)', 'Purchase GRN', 2500, 24.5, 'PO-2026-801', '2026-12-06T09:15:00Z', 'Kavita Bhosale'],
      ['mov-02', 'raw_material', 'rm-05', 'Refined Sunflower & Palmolein Cooking Oil', 'Purchase GRN', 1000, 134.0, 'PO-2026-803', '2026-12-07T11:30:00Z', 'Kavita Bhosale'],
      ['mov-03', 'raw_material', 'rm-01', 'Fresh Chipping Potatoes (LR Grade)', 'Production Issue', -650, 24.5, 'WO-2026-401', '2026-12-05T07:30:00Z', 'Priya Kulkarni'],
      ['mov-04', 'finished_sku', skuIdsByProd['prod-01'][0], 'Classic Salted Chips (50g)', 'Production Output', 1765, 11.4, 'WO-2026-401', '2026-12-06T16:10:00Z', 'Priya Kulkarni'],
      ['mov-05', 'finished_sku', skuIdsByProd['prod-01'][0], 'Classic Salted Chips (50g)', 'Sales Dispatch', -1100, 11.4, 'SO-2026-1204', '2026-12-08T06:45:00Z', 'Siddharth Patil'],
      ['mov-06', 'finished_sku', skuIdsByProd['prod-04'][0], 'Tomato Chips (50g)', 'Sales Dispatch', -800, 11.4, 'SO-2026-1204', '2026-12-08T06:45:00Z', 'Siddharth Patil'],
    ];
    const movStmt = db.prepare(
      `INSERT INTO stock_movements (id, item_type, item_id, item_name, movement_type, quantity_delta, unit_cost, reference_code, created_at, performed_by, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const m of movements) movStmt.run(...m);

    // Workflow Automation Rules
    const rules: Array<[string, string, string, string, string, string, number, string, number]> = [
      ['wf-01', 'Auto-Flag Low Raw Material Reorder', 'Inventory Threshold', 'Raw material stock <= minimum safety stock', 'Generate Critical/High Alert & Draft Reorder Quantity', 'Procurement and Supply Chain', 1, '2026-12-09T07:00:00Z', 14],
      ['wf-02', 'FEFO Batch Priority & Expiry Lock', 'Batch Expiry Monitor', 'Batch expires within 15 days or past expiry date', 'Block expired dispatch, prioritize earliest-expiry lot', 'Inventory and Warehouse', 1, '2026-12-09T07:00:00Z', 29],
      ['wf-03', 'QC Wastage & Rejection Quarantine', 'Quality Inspection Hook', 'QC result Rejected/Hold or wastage > 4.5%', 'Quarantine batch from FEFO pool & alert QA Lead', 'Quality Control', 1, '2026-12-08T16:20:00Z', 6],
      ['wf-04', 'Shift Attendance Missing Check-In Escalation', 'Attendance Schedule', 'Active employee unchecked-in past shift start', 'Notify HR & employee portal for regularization', 'Administration', 1, '2026-12-09T09:30:00Z', 11],
      ['wf-05', 'Accounts Receivable Overdue Escalation', 'Finance Due-Date Watch', 'Invoice balance > 0 past payment due date', 'Flag overdue customer account & pause credit expansion', 'Finance and Accounts', 1, '2026-12-09T08:00:00Z', 9],
      ['wf-06', 'Department Monthly Budget Guardrail', 'Expense Ledger Rule', 'Department spend > 100% of monthly budget or > 2.2x avg', 'Alert Owner Portal Finance & require sign-off', 'Finance and Accounts', 1, '2026-12-08T18:10:00Z', 4],
      ['wf-07', 'Slow-Moving SKU Trade Clearance Alert', 'Sales Velocity Watch', 'Finished SKU unsold > 45 days with positive stock', 'Recommend distributor bundle promo to Sales Manager', 'Sales and Marketing', 1, '2026-12-09T07:00:00Z', 3],
    ];
    const wfStmt = db.prepare(
      `INSERT INTO workflow_rules (id, name, trigger_type, condition_summary, automated_action, department, enabled, last_triggered_at, executions_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of rules) wfStmt.run(...r);

    logAudit('System Seed', 'System Engine', 'DEMO_DATASET_INITIALIZED', 'database', 'nutriva_foods.db', 'Initialized realistic Pune demo dataset across all 20 products, 44 SKUs, 17 raw materials, and 7 departments.');
  });

  runSeed();
  syncNotificationsEngine();
}

export function getCompanySettings(): CompanySettings {
  const row = db.prepare('SELECT * FROM company_settings WHERE id = 1').get() as {
    company_name: string;
    tagline: string;
    location: string;
    gstin: string;
    fssai_license: string;
    official_logo_url: string | null;
    official_logo_uploaded_at: string | null;
    auth_mode: 'evaluation_open' | 'production_ready';
    thresholds_json: string;
  };
  return {
    companyName: row.company_name,
    tagline: row.tagline,
    location: row.location,
    gstin: row.gstin,
    fssaiLicense: row.fssai_license,
    officialLogoUrl: row.official_logo_url,
    officialLogoUploadedAt: row.official_logo_uploaded_at,
    authMode: row.auth_mode,
    thresholds: JSON.parse(row.thresholds_json) as NotificationThresholds,
  };
}

export function getAllRawMaterials(): RawMaterial[] {
  const rows = db
    .prepare(
      `SELECT rm.*, s.name as supplier_name
       FROM raw_materials rm
       LEFT JOIN suppliers s ON s.id = rm.supplier_id
       ORDER BY rm.code ASC`
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: r.id as string,
    code: r.code as string,
    name: r.name as string,
    category: r.category as RawMaterial['category'],
    unit: r.unit as RawMaterial['unit'],
    currentStock: Number(r.current_stock),
    physicalAuditStock: Number(r.physical_audit_stock),
    minStock: Number(r.min_stock),
    unitCost: Number(r.unit_cost),
    supplierId: r.supplier_id as string,
    supplierName: (r.supplier_name as string) || '',
    lastRestocked: r.last_restocked as string,
    storageZone: r.storage_zone as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllSkus(): ProductSku[] {
  const rows = db
    .prepare(
      `SELECT s.*, p.name as product_name, p.category as category
       FROM product_skus s
       JOIN finished_products p ON p.id = s.product_id
       ORDER BY p.product_code ASC, s.pack_weight_grams ASC`
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: r.id as string,
    productId: r.product_id as string,
    productName: r.product_name as string,
    category: r.category as ProductCategory,
    skuCode: r.sku_code as string,
    packSizeLabel: r.pack_size_label as string,
    packWeightGrams: Number(r.pack_weight_grams),
    sellingPrice: Number(r.selling_price),
    manufacturingCost: Number(r.manufacturing_cost),
    currentStock: Number(r.current_stock),
    physicalAuditStock: Number(r.physical_audit_stock),
    minStock: Number(r.min_stock),
    lastSoldDate: r.last_sold_date as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllFinishedProducts(): FinishedProduct[] {
  const prods = db.prepare('SELECT * FROM finished_products ORDER BY product_code ASC').all() as Array<Record<string, unknown>>;
  const skus = getAllSkus();
  const byProd = new Map<string, ProductSku[]>();
  for (const s of skus) {
    const arr = byProd.get(s.productId) ?? [];
    arr.push(s);
    byProd.set(s.productId, arr);
  }
  return prods.map((p) => ({
    id: p.id as string,
    productCode: p.product_code as string,
    name: p.name as string,
    category: p.category as ProductCategory,
    shelfLifeDays: Number(p.shelf_life_days),
    flavorProfile: p.flavor_profile as string,
    packagingImageUrl: (p.packaging_image_url as string | null) ?? null,
    packagingGeneratedAt: (p.packaging_generated_at as string | null) ?? null,
    isDemo: Boolean(p.is_demo),
    skus: byProd.get(p.id as string) ?? [],
  }));
}

export function getAllBatches(): ProductBatch[] {
  const rows = db
    .prepare(
      `SELECT b.*, s.sku_code, s.pack_size_label, p.name as product_name
       FROM product_batches b
       JOIN product_skus s ON s.id = b.sku_id
       JOIN finished_products p ON p.id = s.product_id
       ORDER BY b.expiry_date ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    batchCode: r.batch_code as string,
    skuId: r.sku_id as string,
    skuCode: r.sku_code as string,
    productName: r.product_name as string,
    packSizeLabel: r.pack_size_label as string,
    workOrderId: (r.work_order_id as string | null) ?? null,
    manufactureDate: r.manufacture_date as string,
    expiryDate: r.expiry_date as string,
    initialQty: Number(r.initial_qty),
    availableQty: Number(r.available_qty),
    unitCost: Number(r.unit_cost),
    qcStatus: r.qc_status as ProductBatch['qcStatus'],
    warehouseZone: r.warehouse_zone as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllEmployees(): Employee[] {
  const rows = db.prepare('SELECT * FROM employees ORDER BY employee_code ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    employeeCode: r.employee_code as string,
    fullName: r.full_name as string,
    roleTitle: r.role_title as string,
    department: r.department as Employee['department'],
    email: r.email as string,
    phone: r.phone as string,
    shift: r.shift as Employee['shift'],
    joiningDate: r.joining_date as string,
    monthlySalary: Number(r.monthly_salary),
    status: r.status as Employee['status'],
    managerName: r.manager_name as string,
    emergencyContact: r.emergency_contact as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllAttendance(): AttendanceRecord[] {
  const rows = db
    .prepare(
      `SELECT a.*, e.full_name as employee_name, e.department
       FROM attendance a
       JOIN employees e ON e.id = a.employee_id
       ORDER BY a.date DESC, e.employee_code ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    employeeId: r.employee_id as string,
    employeeName: r.employee_name as string,
    department: r.department as AttendanceRecord['department'],
    date: r.date as string,
    checkIn: (r.check_in as string | null) ?? null,
    checkOut: (r.check_out as string | null) ?? null,
    hoursWorked: Number(r.hours_worked),
    status: r.status as AttendanceRecord['status'],
    notes: r.notes as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllTasks(): TaskRecord[] {
  const rows = db
    .prepare(
      `SELECT t.*, e.full_name as assigned_to_name
       FROM tasks t
       JOIN employees e ON e.id = t.assigned_to_id
       ORDER BY t.due_date ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    title: r.title as string,
    description: r.description as string,
    assignedToId: r.assigned_to_id as string,
    assignedToName: r.assigned_to_name as string,
    department: r.department as TaskRecord['department'],
    dueDate: r.due_date as string,
    priority: r.priority as TaskRecord['priority'],
    status: r.status as TaskRecord['status'],
    progressPct: Number(r.progress_pct),
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllLeaveRequests(): LeaveRequest[] {
  const rows = db
    .prepare(
      `SELECT l.*, e.full_name as employee_name, e.department
       FROM leave_requests l
       JOIN employees e ON e.id = l.employee_id
       ORDER BY l.applied_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    employeeId: r.employee_id as string,
    employeeName: r.employee_name as string,
    department: r.department as LeaveRequest['department'],
    leaveType: r.leave_type as LeaveRequest['leaveType'],
    startDate: r.start_date as string,
    endDate: r.end_date as string,
    days: Number(r.days),
    reason: r.reason as string,
    status: r.status as LeaveRequest['status'],
    appliedAt: r.applied_at as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllPayslips(): PayslipRecord[] {
  const rows = db
    .prepare(
      `SELECT p.*, e.full_name as employee_name, e.department
       FROM payslips p
       JOIN employees e ON e.id = p.employee_id
       ORDER BY p.month_label DESC, e.employee_code ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    employeeId: r.employee_id as string,
    employeeName: r.employee_name as string,
    department: r.department as PayslipRecord['department'],
    monthLabel: r.month_label as string,
    basicPay: Number(r.basic_pay),
    hra: Number(r.hra),
    allowances: Number(r.allowances),
    pfDeduction: Number(r.pf_deduction),
    taxDeduction: Number(r.tax_deduction),
    netPay: Number(r.net_pay),
    paymentStatus: r.payment_status as PayslipRecord['paymentStatus'],
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllAnnouncements(): AnnouncementRecord[] {
  const rows = db.prepare('SELECT * FROM announcements ORDER BY published_date DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    title: r.title as string,
    body: r.body as string,
    department: r.department as AnnouncementRecord['department'],
    publishedDate: r.published_date as string,
    author: r.author as string,
    priority: r.priority as AnnouncementRecord['priority'],
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllBomItems(): BomItem[] {
  const rows = db
    .prepare(
      `SELECT b.*, p.name as product_name, rm.name as raw_material_name, rm.unit
       FROM bom_items b
       JOIN finished_products p ON p.id = b.product_id
       JOIN raw_materials rm ON rm.id = b.raw_material_id
       ORDER BY p.product_code ASC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    productId: r.product_id as string,
    productName: r.product_name as string,
    rawMaterialId: r.raw_material_id as string,
    rawMaterialName: r.raw_material_name as string,
    unit: r.unit as string,
    qtyPer100Kg: Number(r.qty_per_100kg),
  }));
}

export function getAllWorkOrders(): WorkOrder[] {
  const rows = db
    .prepare(
      `SELECT w.*, s.sku_code, s.pack_size_label, p.name as product_name
       FROM work_orders w
       JOIN product_skus s ON s.id = w.sku_id
       JOIN finished_products p ON p.id = s.product_id
       ORDER BY w.scheduled_start DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    orderNumber: r.order_number as string,
    skuId: r.sku_id as string,
    skuCode: r.sku_code as string,
    productName: r.product_name as string,
    packSizeLabel: r.pack_size_label as string,
    plannedQty: Number(r.planned_qty),
    producedQty: Number(r.produced_qty),
    wastageQty: Number(r.wastage_qty),
    wastagePct: Number(r.wastage_pct),
    stage: r.stage as WorkOrder['stage'],
    scheduledStart: r.scheduled_start as string,
    scheduledEnd: r.scheduled_end as string,
    supervisorName: r.supervisor_name as string,
    materialShortageNote: (r.material_shortage_note as string | null) ?? null,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllQualityInspections(): QualityInspection[] {
  const rows = db
    .prepare(
      `SELECT q.*, b.batch_code, p.name as product_name
       FROM quality_inspections q
       JOIN product_batches b ON b.id = q.batch_id
       JOIN product_skus s ON s.id = b.sku_id
       JOIN finished_products p ON p.id = s.product_id
       ORDER BY q.inspection_date DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    inspectionCode: r.inspection_code as string,
    batchId: r.batch_id as string,
    batchCode: r.batch_code as string,
    productName: r.product_name as string,
    inspectedBy: r.inspected_by as string,
    inspectionDate: r.inspection_date as string,
    moisturePct: Number(r.moisture_pct),
    crispnessScore: Number(r.crispness_score),
    packagingSealOk: Boolean(r.packaging_seal_ok),
    hygienePass: Boolean(r.hygiene_pass),
    wastagePct: Number(r.wastage_pct),
    result: r.result as QualityInspection['result'],
    remarks: r.remarks as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllStockMovements(): StockMovement[] {
  const rows = db.prepare('SELECT * FROM stock_movements ORDER BY created_at DESC LIMIT 120').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    itemType: r.item_type as StockMovement['itemType'],
    itemId: r.item_id as string,
    itemName: r.item_name as string,
    movementType: r.movement_type as StockMovement['movementType'],
    quantityDelta: Number(r.quantity_delta),
    unitCost: Number(r.unit_cost),
    referenceCode: r.reference_code as string,
    createdAt: r.created_at as string,
    performedBy: r.performed_by as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllCustomers(): Customer[] {
  const rows = db.prepare('SELECT * FROM customers ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    customerCode: r.customer_code as string,
    name: r.name as string,
    segment: r.segment as Customer['segment'],
    city: r.city as string,
    contactPerson: r.contact_person as string,
    phone: r.phone as string,
    email: r.email as string,
    creditLimit: Number(r.credit_limit),
    outstandingBalance: Number(r.outstanding_balance),
    lastOrderDate: r.last_order_date as string,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllSalesOrders(): SalesOrder[] {
  const rows = db
    .prepare(
      `SELECT so.*, c.name as customer_name, c.city as customer_city
       FROM sales_orders so
       JOIN customers c ON c.id = so.customer_id
       ORDER BY so.order_date DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const itemRows = db
    .prepare(
      `SELECT i.*, s.sku_code, s.pack_size_label, p.name as product_name
       FROM sales_order_items i
       JOIN product_skus s ON s.id = i.sku_id
       JOIN finished_products p ON p.id = s.product_id`
    )
    .all() as Array<Record<string, unknown>>;

  const itemsByOrder = new Map<string, SalesOrderItem[]>();
  for (const ir of itemRows) {
    const arr = itemsByOrder.get(ir.order_id as string) ?? [];
    arr.push({
      id: ir.id as string,
      orderId: ir.order_id as string,
      skuId: ir.sku_id as string,
      skuCode: ir.sku_code as string,
      productName: ir.product_name as string,
      packSizeLabel: ir.pack_size_label as string,
      quantity: Number(ir.quantity),
      unitPrice: Number(ir.unit_price),
      unitCost: Number(ir.unit_cost),
      allocatedBatchCode: (ir.allocated_batch_code as string | null) ?? null,
    });
    itemsByOrder.set(ir.order_id as string, arr);
  }

  return rows.map((r) => ({
    id: r.id as string,
    orderNumber: r.order_number as string,
    customerId: r.customer_id as string,
    customerName: r.customer_name as string,
    customerCity: r.customer_city as string,
    orderDate: r.order_date as string,
    dueDate: r.due_date as string,
    deliveryDate: (r.delivery_date as string | null) ?? null,
    status: r.status as SalesOrder['status'],
    totalRevenue: Number(r.total_revenue),
    totalCogs: Number(r.total_cogs),
    cashReceived: Number(r.cash_received),
    paymentStatus: r.payment_status as SalesOrder['paymentStatus'],
    dispatchVehicle: (r.dispatch_vehicle as string | null) ?? null,
    routeZone: r.route_zone as string,
    items: itemsByOrder.get(r.id as string) ?? [],
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllSuppliers(): Supplier[] {
  const rows = db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    supplierCode: r.supplier_code as string,
    name: r.name as string,
    city: r.city as string,
    category: r.category as string,
    contactPerson: r.contact_person as string,
    phone: r.phone as string,
    onTimeRatePct: Number(r.on_time_rate_pct),
    qualityRating: Number(r.quality_rating),
    payableBalance: Number(r.payable_balance),
    paymentDueDate: (r.payment_due_date as string | null) ?? null,
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllPurchaseOrders(): PurchaseOrder[] {
  const rows = db
    .prepare(
      `SELECT po.*, s.name as supplier_name, rm.name as raw_material_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN raw_materials rm ON rm.id = po.raw_material_id
       ORDER BY po.order_date DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    poNumber: r.po_number as string,
    supplierId: r.supplier_id as string,
    supplierName: r.supplier_name as string,
    rawMaterialId: r.raw_material_id as string,
    rawMaterialName: r.raw_material_name as string,
    quantity: Number(r.quantity),
    unit: r.unit as string,
    unitCost: Number(r.unit_cost),
    totalAmount: Number(r.total_amount),
    orderDate: r.order_date as string,
    expectedDate: r.expected_date as string,
    status: r.status as PurchaseOrder['status'],
    paymentStatus: r.payment_status as PurchaseOrder['paymentStatus'],
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllExpenses(): FinancialExpense[] {
  const rows = db.prepare('SELECT * FROM financial_expenses ORDER BY date DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    expenseCode: r.expense_code as string,
    date: r.date as string,
    department: r.department as FinancialExpense['department'],
    category: r.category as FinancialExpense['category'],
    description: r.description as string,
    amount: Number(r.amount),
    paymentStatus: r.payment_status as FinancialExpense['paymentStatus'],
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllBudgets(): DepartmentBudget[] {
  const rows = db.prepare('SELECT * FROM department_budgets ORDER BY department ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    department: r.department as DepartmentBudget['department'],
    monthlyBudget: Number(r.monthly_budget),
  }));
}

export function getAllDispatches(): WarehouseDispatch[] {
  const rows = db
    .prepare(
      `SELECT d.*, so.order_number, c.name as customer_name
       FROM warehouse_dispatches d
       JOIN sales_orders so ON so.id = d.sales_order_id
       JOIN customers c ON c.id = so.customer_id
       ORDER BY d.scheduled_date DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    dispatchCode: r.dispatch_code as string,
    salesOrderId: r.sales_order_id as string,
    orderNumber: r.order_number as string,
    customerName: r.customer_name as string,
    route: r.route as string,
    vehicleNumber: r.vehicle_number as string,
    driverName: r.driver_name as string,
    warehouseZone: r.warehouse_zone as string,
    scheduledDate: r.scheduled_date as string,
    status: r.status as WarehouseDispatch['status'],
    isDemo: Boolean(r.is_demo),
  }));
}

export function getAllWorkflowRules(): WorkflowRule[] {
  const rows = db.prepare('SELECT * FROM workflow_rules ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    triggerType: r.trigger_type as string,
    conditionSummary: r.condition_summary as string,
    automatedAction: r.automated_action as string,
    department: r.department as WorkflowRule['department'],
    enabled: Boolean(r.enabled),
    lastTriggeredAt: (r.last_triggered_at as string | null) ?? null,
    executionsCount: Number(r.executions_count),
  }));
}

export function getAllNotifications(): NotificationItem[] {
  const rows = db
    .prepare(
      `SELECT * FROM notifications
       ORDER BY
         CASE status WHEN 'unread' THEN 0 WHEN 'read' THEN 1 WHEN 'dismissed' THEN 2 ELSE 3 END,
         CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
         date DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    ruleKey: r.rule_key as string,
    category: r.category as string,
    title: r.title as string,
    description: r.description as string,
    relatedRecordType: r.related_record_type as string,
    relatedRecordId: r.related_record_id as string,
    relatedRecordLabel: r.related_record_label as string,
    date: r.date as string,
    priority: r.priority as NotificationItem['priority'],
    recommendedAction: r.recommended_action as string,
    status: r.status as NotificationItem['status'],
    targetPortal: r.target_portal as NotificationItem['targetPortal'],
    targetEmployeeId: (r.target_employee_id as string | null) ?? null,
  }));
}

export function getAuditLogs(): AuditLogEntry[] {
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 150').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    timestamp: r.timestamp as string,
    actor: r.actor as string,
    portal: r.portal as AuditLogEntry['portal'],
    action: r.action as string,
    entityType: r.entity_type as string,
    entityId: r.entity_id as string,
    details: r.details as string,
  }));
}

/**
 * Evaluates all deterministic rules and upserts alerts without creating duplicate unresolved alerts.
 * Auto-resolves alerts whose underlying condition has cleared.
 */
export function syncNotificationsEngine(): NotificationItem[] {
  const settings = getCompanySettings();
  const candidates = evaluateNotificationRules({
    todayIso: TODAY_ISO,
    thresholds: settings.thresholds,
    rawMaterials: getAllRawMaterials(),
    skus: getAllSkus(),
    batches: getAllBatches(),
    employees: getAllEmployees(),
    attendance: getAllAttendance(),
    tasks: getAllTasks(),
    leaveRequests: getAllLeaveRequests(),
    workOrders: getAllWorkOrders(),
    inspections: getAllQualityInspections(),
    salesOrders: getAllSalesOrders(),
    suppliers: getAllSuppliers(),
    purchaseOrders: getAllPurchaseOrders(),
    expenses: getAllExpenses(),
    budgets: getAllBudgets(),
  });

  const activeKeys = new Set(candidates.map((c) => c.ruleKey));

  const tx = db.transaction(() => {
    const existingRows = db
      .prepare(`SELECT id, rule_key, status FROM notifications WHERE status IN ('unread', 'read', 'dismissed')`)
      .all() as Array<{ id: string; rule_key: string; status: string }>;

    const existingByKey = new Map(existingRows.map((r) => [r.rule_key, r]));

    // Auto-resolve any previously active alert whose condition is now fixed
    for (const row of existingRows) {
      if (!activeKeys.has(row.rule_key) && row.status !== 'dismissed') {
        db.prepare(`UPDATE notifications SET status = 'resolved' WHERE id = ?`).run(row.id);
      }
    }

    const insertStmt = db.prepare(
      `INSERT INTO notifications
       (id, rule_key, category, title, description, related_record_type, related_record_id, related_record_label, date, priority, recommended_action, status, target_portal, target_employee_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unread', ?, ?)`
    );
    const updateStmt = db.prepare(
      `UPDATE notifications
       SET title = ?, description = ?, priority = ?, recommended_action = ?, related_record_label = ?, date = ?
       WHERE id = ?`
    );

    for (const c of candidates) {
      const existing = existingByKey.get(c.ruleKey);
      if (existing) {
        // Keep existing read/dismissed status, never duplicate unresolved alerts
        if (existing.status !== 'dismissed') {
          updateStmt.run(
            c.title,
            c.description,
            c.priority,
            c.recommendedAction,
            c.relatedRecordLabel,
            c.date,
            existing.id
          );
        }
      } else {
        const id = `NTF-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        insertStmt.run(
          id,
          c.ruleKey,
          c.category,
          c.title,
          c.description,
          c.relatedRecordType,
          c.relatedRecordId,
          c.relatedRecordLabel,
          c.date,
          c.priority,
          c.recommendedAction,
          c.targetPortal,
          c.targetEmployeeId ?? null
        );
      }
    }
  });

  tx();
  return getAllNotifications();
}
