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
} from '../types/erp';
import { evaluateNotificationRules } from './businessRules';

export const STANDALONE_TODAY_ISO = '2026-12-09';

export interface StandaloneErpState {
  version: number;
  todayIso: string;
  settings: CompanySettings;
  employees: Employee[];
  attendance: AttendanceRecord[];
  tasks: TaskRecord[];
  leaveRequests: LeaveRequest[];
  payslips: PayslipRecord[];
  announcements: AnnouncementRecord[];
  suppliers: Supplier[];
  rawMaterials: RawMaterial[];
  finishedProducts: FinishedProduct[];
  skus: ProductSku[];
  batches: ProductBatch[];
  bomItems: BomItem[];
  workOrders: WorkOrder[];
  qualityInspections: QualityInspection[];
  stockMovements: StockMovement[];
  customers: Customer[];
  salesOrders: SalesOrder[];
  purchaseOrders: PurchaseOrder[];
  expenses: FinancialExpense[];
  budgets: DepartmentBudget[];
  dispatches: WarehouseDispatch[];
  workflowRules: WorkflowRule[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
}

export function syncStandaloneNotifications(state: StandaloneErpState): void {
  const candidates = evaluateNotificationRules({
    todayIso: state.todayIso,
    thresholds: state.settings.thresholds,
    rawMaterials: state.rawMaterials,
    skus: state.skus,
    batches: state.batches,
    employees: state.employees,
    attendance: state.attendance,
    tasks: state.tasks,
    leaveRequests: state.leaveRequests,
    workOrders: state.workOrders,
    inspections: state.qualityInspections,
    salesOrders: state.salesOrders,
    suppliers: state.suppliers,
    purchaseOrders: state.purchaseOrders,
    expenses: state.expenses,
    budgets: state.budgets,
  });

  const existingByKey = new Map<string, NotificationItem>();
  for (const n of state.notifications) {
    if (!existingByKey.has(n.ruleKey)) {
      existingByKey.set(n.ruleKey, n);
    }
  }

  const activeKeys = new Set<string>();
  const nextList: NotificationItem[] = [];

  for (const c of candidates) {
    activeKeys.add(c.ruleKey);
    const prev = existingByKey.get(c.ruleKey);
    if (prev) {
      nextList.push({
        ...prev,
        title: c.title,
        description: c.description,
        priority: c.priority,
        recommendedAction: c.recommendedAction,
        date: c.date,
      });
    } else {
      nextList.push({
        ...c,
        id: `ntf-${c.ruleKey.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
        status: 'unread',
      });
    }
  }

  // Keep recently resolved or dismissed alerts for audit continuity
  for (const prev of state.notifications) {
    if (!activeKeys.has(prev.ruleKey) && (prev.status === 'resolved' || prev.status === 'dismissed')) {
      nextList.push(prev);
    }
  }

  state.notifications = nextList;
}

export function createInitialStandaloneState(): StandaloneErpState {
  const defaultThresholds: NotificationThresholds = {
    expiryWarningDays: 15,
    unsoldAgeDays: 45,
    wastageThresholdPct: 4.5,
    lateCheckinCutoff: '09:15',
    unusualExpenseMultiplier: 2.2,
    overduePaymentGraceDays: 0,
  };

  const settings: CompanySettings = {
    companyName: 'NUTRIVA Foods',
    tagline: 'Fresh Quality. Reliable Production.',
    location: 'Pune, Maharashtra, India',
    gstin: '27XXXXXXXX1Z5',
    fssaiLicense: '115XXXXXXXX942',
    officialLogoUrl: '/assets/aistudio/NUTRIVA_Foods_logo_08831fa3.png',
    officialLogoUploadedAt: '2026-12-09T08:00:00Z',
    authMode: 'evaluation_open',
    thresholds: defaultThresholds,
  };

  const employeeTuples: Array<[string, string, string, string, Employee['department'], string, string, Employee['shift'], string, number, Employee['status'], string, string]> = [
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

  const employees: Employee[] = employeeTuples.map((e) => ({
    id: e[0],
    employeeCode: e[1],
    fullName: e[2],
    roleTitle: e[3],
    department: e[4],
    email: e[5],
    phone: e[6],
    shift: e[7],
    joiningDate: e[8],
    monthlySalary: e[9],
    status: e[10],
    managerName: e[11],
    emergencyContact: e[12],
    isDemo: true,
  }));

  const empById = new Map(employees.map((e) => [e.id, e]));

  const attDates = ['2026-12-09', '2026-12-08', '2026-12-07', '2026-12-05', '2026-12-04'];
  const attendance: AttendanceRecord[] = [];
  let attIdx = 1;
  for (const d of attDates) {
    for (const e of employees) {
      if (e.id === 'emp-14' && d >= '2026-12-08') {
        attendance.push({
          id: `att-${attIdx++}`,
          employeeId: e.id,
          employeeName: e.fullName,
          department: e.department,
          date: d,
          checkIn: null,
          checkOut: null,
          hoursWorked: 0,
          status: 'On Leave',
          notes: 'Approved Earned Leave',
          isDemo: true,
        });
        continue;
      }
      if (e.id === 'emp-12' && d === '2026-12-09') continue;
      const isLate = e.id === 'emp-08' && (d === '2026-12-05' || d === '2026-12-07' || d === '2026-12-09');
      const isToday = d === '2026-12-09';
      const checkIn = isLate ? '07:42' : e.shift.startsWith('Morning') ? '06:58' : e.shift.startsWith('Evening') ? '14:56' : '08:57';
      const checkOut = isToday ? null : e.shift.startsWith('Morning') ? '15:34' : e.shift.startsWith('Evening') ? '23:32' : '17:38';
      const hrs = isToday ? 4.5 : isLate ? 7.8 : 8.5;
      attendance.push({
        id: `att-${attIdx++}`,
        employeeId: e.id,
        employeeName: e.fullName,
        department: e.department,
        date: d,
        checkIn,
        checkOut,
        hoursWorked: hrs,
        status: isLate ? 'Late' : 'Present',
        notes: isLate ? 'Traffic delay at Nashik Phata' : '',
        isDemo: true,
      });
    }
  }

  const taskTuples: Array<[string, string, string, string, TaskRecord['department'], string, TaskRecord['priority'], TaskRecord['status'], number]> = [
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

  const tasks: TaskRecord[] = taskTuples
    .map((t) => ({
      id: t[0],
      title: t[1],
      description: t[2],
      assignedToId: t[3],
      assignedToName: empById.get(t[3])?.fullName ?? '',
      department: t[4],
      dueDate: t[5],
      priority: t[6],
      status: t[7],
      progressPct: t[8],
      isDemo: true,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const leaveTuples: Array<[string, string, LeaveRequest['leaveType'], string, string, number, string, LeaveRequest['status'], string]> = [
    ['lv-01', 'emp-02', 'Casual Leave', '2026-12-16', '2026-12-17', 2, 'Family function in Satara', 'Pending', '2026-12-08'],
    ['lv-02', 'emp-09', 'Sick Leave', '2026-12-11', '2026-12-11', 1, 'Dental appointment in Pimpri', 'Pending', '2026-12-09'],
    ['lv-03', 'emp-14', 'Earned Leave', '2026-12-08', '2026-12-11', 4, 'Annual family trip', 'Approved', '2026-12-01'],
    ['lv-04', 'emp-13', 'Casual Leave', '2026-11-28', '2026-11-28', 1, 'Personal errand', 'Rejected', '2026-11-25'],
  ];

  const leaveRequests: LeaveRequest[] = leaveTuples
    .map((l) => {
      const emp = empById.get(l[1]);
      return {
        id: l[0],
        employeeId: l[1],
        employeeName: emp?.fullName ?? '',
        department: emp?.department,
        leaveType: l[2],
        startDate: l[3],
        endDate: l[4],
        days: l[5],
        reason: l[6],
        status: l[7],
        appliedAt: l[8],
        isDemo: true,
      };
    })
    .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));

  const payslips: PayslipRecord[] = [];
  let payIdx = 1;
  for (const monthLabel of ['November 2026', 'October 2026']) {
    for (const e of employees) {
      const gross = e.monthlySalary;
      const basic = Math.round(gross * 0.55);
      const hra = Math.round(gross * 0.25);
      const allowances = gross - basic - hra;
      const pf = Math.round(basic * 0.12);
      const tax = gross > 55000 ? Math.round(gross * 0.06) : 200;
      const net = gross - pf - tax;
      payslips.push({
        id: `pay-${payIdx++}`,
        employeeId: e.id,
        employeeName: e.fullName,
        department: e.department,
        monthLabel,
        basicPay: basic,
        hra,
        allowances,
        pfDeduction: pf,
        taxDeduction: tax,
        netPay: net,
        paymentStatus: 'Processed',
        isDemo: true,
      });
    }
  }

  const announcements: AnnouncementRecord[] = [
    { id: 'ann-01', title: 'FSSAI Quarterly Hygiene & Traceability Audit — Dec 18', body: 'All Production, Quality Control, and Warehouse teams must ensure FEFO batch labels and allergen cleaning logs are updated 48 hours prior to audit.', department: 'All Departments', publishedDate: '2026-12-07', author: 'Vikram Deshmukh', priority: 'Important', isDemo: true },
    { id: 'ann-02', title: 'New Packaging Film Roll Specification for Roasted Snacks', body: 'Procurement has onboarded moisture-barrier matte pouches for Salted Peanuts and Peri Peri Chana. Sealing jaws to be set at 142°C.', department: 'Production', publishedDate: '2026-12-05', author: 'Priya Kulkarni', priority: 'Important', isDemo: true },
    { id: 'ann-03', title: 'Winter Potato Harvest Arrivals from Manchar Belt', body: 'Low-sugar chipping potatoes have arrived in Cold Store A. QC moisture tests confirm <1.8% reducing sugars.', department: 'Procurement and Supply Chain', publishedDate: '2026-12-04', author: 'Kavita Bhosale', priority: 'General', isDemo: true },
    { id: 'ann-04', title: 'November Salary Demo Slips Available in Employee Portal', body: 'Employees can review November 2026 payslip breakdown and submit any attendance regularization before the 12th.', department: 'All Departments', publishedDate: '2026-12-02', author: 'Ananya Sawant', priority: 'General', isDemo: true },
    { id: 'ann-05', title: 'Pune & Pimpri Route Dispatch Cutoff Moved to 06:30 AM', body: 'To improve on-time distributor deliveries across Wakad, Baner, and Kothrud, morning loading bays close at 06:15 AM sharp.', department: 'Inventory and Warehouse', publishedDate: '2026-12-01', author: 'Siddharth Patil', priority: 'General', isDemo: true },
  ];

  const supplierTuples: Array<[string, string, string, string, string, string, string, number, number, number, string | null]> = [
    ['sup-01', 'SUP-001', 'Sahyadri Agro Farms', 'Pune, Maharashtra, India', 'Produce (Potatoes & Corn)', 'Dattatray Wagh', '+91 XXXXX XXXXX', 96.4, 4.8, 72000, '2026-12-18'],
    ['sup-02', 'SUP-002', 'Deccan Roller Flour Mills', 'Pune, Maharashtra, India', 'Flour & Grains', 'Suresh Kulkarni', '+91 XXXXX XXXXX', 93.2, 4.6, 114000, '2026-12-04'],
    ['sup-03', 'SUP-003', 'Konkan Edible Oils Ltd', 'Pune, Maharashtra, India', 'Cooking Oils', 'Prakash Naik', '+91 XXXXX XXXXX', 91.5, 4.5, 148000, '2026-12-20'],
    ['sup-04', 'SUP-004', 'Kolhapur Spice & Seasoning Co', 'Kolhapur, Maharashtra, India', 'Spices, Salt & Seasonings', 'Nitin Patil', '+91 XXXXX XXXXX', 94.8, 4.7, 38500, '2026-12-15'],
    ['sup-05', 'SUP-005', 'Gokul Dairy & Ingredients', 'Pune, Maharashtra, India', 'Butter, Cocoa & Coconut', 'Mahesh Deshpande', '+91 XXXXX XXXXX', 89.0, 4.4, 62000, '2026-12-14'],
    ['sup-06', 'SUP-006', 'Solapur Pulses & Groundnut Traders', 'Solapur, Maharashtra, India', 'Peanuts & Chana', 'Vilas Shinde', '+91 XXXXX XXXXX', 92.7, 4.6, 54000, '2026-12-19'],
    ['sup-07', 'SUP-007', 'Pune Flexipack & Cartons', 'Pune, Maharashtra, India', 'Packaging Film & Cartons', 'Harshal Joshi', '+91 XXXXX XXXXX', 95.1, 4.7, 86000, '2026-12-02'],
  ];

  const suppliers: Supplier[] = supplierTuples
    .map((s) => ({
      id: s[0],
      supplierCode: s[1],
      name: s[2],
      city: s[3],
      category: s[4],
      contactPerson: s[5],
      phone: s[6],
      onTimeRatePct: s[7],
      qualityRating: s[8],
      payableBalance: s[9],
      paymentDueDate: s[10],
      isDemo: true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const supById = new Map(suppliers.map((s) => [s.id, s]));

  const rmTuples: Array<[string, string, string, RawMaterial['category'], RawMaterial['unit'], number, number, number, number, string, string, string]> = [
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

  const rawMaterials: RawMaterial[] = rmTuples
    .map((r) => ({
      id: r[0],
      code: r[1],
      name: r[2],
      category: r[3],
      unit: r[4],
      currentStock: r[5],
      physicalAuditStock: r[6],
      minStock: r[7],
      unitCost: r[8],
      supplierId: r[9],
      supplierName: supById.get(r[9])?.name ?? '',
      lastRestocked: r[10],
      storageZone: r[11],
      isDemo: true,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));

  const rmById = new Map(rawMaterials.map((r) => [r.id, r]));

  const prodTuples: Array<[string, string, string, ProductCategory, number, string]> = [
    ['prod-01', 'NV-PC-01', 'Classic Salted Chips', 'Potato Chips', 120, 'Crisp golden potato slices lightly dusted with fine iodized salt'],
    ['prod-02', 'NV-PC-02', 'Masala Chips', 'Potato Chips', 120, 'Spiced Maharashtrian masala blend on kettle-crisp potato chips'],
    ['prod-03', 'NV-PC-03', 'Cream & Onion Chips', 'Potato Chips', 120, 'Savory herb, roasted onion, and cultured cream seasoning'],
    ['prod-04', 'NV-PC-04', 'Tomato Chips', 'Potato Chips', 120, 'Tangy sun-ripened tomato with sweet-spice finish'],
    ['prod-05', 'NV-PC-05', 'Peri Peri Chips', 'Potato Chips', 120, 'Fiery citrus chili and paprika peri peri seasoning'],
    ['prod-06', 'NV-BC-01', 'Glucose Biscuits', 'Biscuits and Cookies', 180, 'Light everyday energy biscuits baked golden brown'],
    ['prod-07', 'NV-BC-02', 'Butter Cookies', 'Biscuits and Cookies', 150, 'Rich cultured butter shortbread cookies with crisp edges'],
    ['prod-08', 'NV-BC-03', 'Chocolate Biscuits', 'Biscuits and Cookies', 150, 'Dutch-process dark cocoa baked biscuits'],
    ['prod-09', 'NV-BC-04', 'Vanilla Cream Biscuits', 'Biscuits and Cookies', 150, 'Crisp twin biscuits filled with smooth Madagascar vanilla creme'],
    ['prod-10', 'NV-BC-05', 'Coconut Biscuits', 'Biscuits and Cookies', 150, 'Toasted desiccated coconut crunch biscuits'],
    ['prod-11', 'NV-NM-01', 'Aloo Bhujia', 'Namkeen and Mixtures', 150, 'Spiced potato and gram flour fine extruded sev'],
    ['prod-12', 'NV-NM-02', 'Khatta Meetha', 'Namkeen and Mixtures', 150, 'Sweet and tangy sev, boondi, peanuts, and crispy lentil mix'],
    ['prod-13', 'NV-NM-03', 'Spicy Mixture', 'Namkeen and Mixtures', 150, 'Bold chili-garlic sev, roasted peanuts, and curry leaf mixture'],
    ['prod-14', 'NV-NM-04', 'Plain Sev', 'Namkeen and Mixtures', 150, 'Classic crispy besan sev for snacking and chaat'],
    ['prod-15', 'NV-NM-05', 'Masala Boondi', 'Namkeen and Mixtures', 150, 'Crunchy spiced gram flour pearls seasoned with black salt & cumin'],
    ['prod-16', 'NV-RS-01', 'Salted Peanuts', 'Roasted Snacks', 180, 'Dry-roasted bold Solapur peanuts with light sea salt'],
    ['prod-17', 'NV-RS-02', 'Masala Peanuts', 'Roasted Snacks', 180, 'Spiced besan-crusted crunchy masala peanuts'],
    ['prod-18', 'NV-RS-03', 'Roasted Chana', 'Roasted Snacks', 180, 'High-protein dry-roasted Bengal gram lightly salted'],
    ['prod-19', 'NV-RS-04', 'Peri Peri Chana', 'Roasted Snacks', 180, 'Zesty peri peri dusted crunchy roasted chana'],
    ['prod-20', 'NV-RS-05', 'Masala Roasted Corn', 'Roasted Snacks', 150, 'Crunchy roasted corn kernels tossed in tangy Indian chaat masala'],
  ];

  const skus: ProductSku[] = [];
  const batches: ProductBatch[] = [];
  const skuIdsByProd: Record<string, string[]> = {};
  let skuCounter = 1;
  let batchCounter = 1;

  for (let i = 0; i < prodTuples.length; i++) {
    const [prodId, prodCode, prodName, category] = prodTuples[i];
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

      let stock = 420 + ((i * 73 + j * 119) % 480);
      let auditStock = stock;
      let lastSold = '2026-12-08';

      if (prodId === 'prod-02' && j === 0) {
        stock = 185;
        auditStock = 185;
      }
      if (prodId === 'prod-10' && j === 1) {
        stock = 210;
        auditStock = 210;
        lastSold = '2026-10-12';
      }
      if (prodId === 'prod-01' && j === 0) {
        stock = 640;
        auditStock = 628;
      }
      if (prodId === 'prod-17' && j === 0) {
        stock = 140;
        auditStock = 140;
      }

      skus.push({
        id: skuId,
        productId: prodId,
        productName: prodName,
        category,
        skuCode,
        packSizeLabel: cfg.label,
        packWeightGrams: cfg.grams,
        sellingPrice: cfg.price,
        manufacturingCost: cfg.cost,
        currentStock: stock,
        physicalAuditStock: auditStock,
        minStock: cfg.min,
        lastSoldDate: lastSold,
        isDemo: true,
      });
      skuIdsByProd[prodId].push(skuId);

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

      let b1Mfg = '2026-10-18';
      let b1Exp = '2027-02-15';
      if (prodId === 'prod-03' && j === 0) {
        b1Mfg = '2026-08-20';
        b1Exp = '2026-12-18';
      } else if (prodId === 'prod-12' && j === 0) {
        b1Mfg = '2026-08-12';
        b1Exp = '2026-12-14';
      } else if (prodId === 'prod-15' && j === 1) {
        b1Mfg = '2026-07-05';
        b1Exp = '2026-12-04';
      }

      const b1Id = `bat-${String(batchCounter++).padStart(3, '0')}`;
      const b2Id = `bat-${String(batchCounter++).padStart(3, '0')}`;
      const cleanSkuSuffix = skuCode.replace(/^NV-/, '');

      batches.push({
        id: b1Id,
        batchCode: `B26-${cleanSkuSuffix}-A`,
        skuId,
        skuCode,
        productName: prodName,
        packSizeLabel: cfg.label,
        workOrderId: null,
        manufactureDate: b1Mfg,
        expiryDate: b1Exp,
        initialQty: b1Qty + 150,
        availableQty: b1Qty,
        unitCost: cfg.cost,
        qcStatus: 'Approved',
        warehouseZone: zone,
        isDemo: true,
      });
      batches.push({
        id: b2Id,
        batchCode: `B26-${cleanSkuSuffix}-B`,
        skuId,
        skuCode,
        productName: prodName,
        packSizeLabel: cfg.label,
        workOrderId: null,
        manufactureDate: '2026-11-28',
        expiryDate: '2027-04-28',
        initialQty: b2Qty + 100,
        availableQty: b2Qty,
        unitCost: cfg.cost,
        qcStatus: 'Approved',
        warehouseZone: zone,
        isDemo: true,
      });
    }
  }

  const skuById = new Map(skus.map((s) => [s.id, s]));

  const q1Sku = skuById.get(skuIdsByProd['prod-05'][0])!;
  batches.push({
    id: 'bat-901',
    batchCode: 'B26-PC0550-Q1',
    skuId: q1Sku.id,
    skuCode: q1Sku.skuCode,
    productName: q1Sku.productName,
    packSizeLabel: q1Sku.packSizeLabel,
    workOrderId: null,
    manufactureDate: '2026-12-07',
    expiryDate: '2027-04-06',
    initialQty: 350,
    availableQty: 350,
    unitCost: 11.4,
    qcStatus: 'Quarantined',
    warehouseZone: 'QC Hold Bay',
    isDemo: true,
  });

  const q2Sku = skuById.get(skuIdsByProd['prod-07'][0])!;
  batches.push({
    id: 'bat-902',
    batchCode: 'B26-BC0210-Q2',
    skuId: q2Sku.id,
    skuCode: q2Sku.skuCode,
    productName: q2Sku.productName,
    packSizeLabel: q2Sku.packSizeLabel,
    workOrderId: null,
    manufactureDate: '2026-12-08',
    expiryDate: '2027-05-07',
    initialQty: 280,
    availableQty: 280,
    unitCost: 13.8,
    qcStatus: 'Pending',
    warehouseZone: 'QC Hold Bay',
    isDemo: true,
  });

  batches.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const finishedProducts: FinishedProduct[] = prodTuples
    .map((p) => ({
      id: p[0],
      productCode: p[1],
      name: p[2],
      category: p[3],
      shelfLifeDays: p[4],
      flavorProfile: p[5],
      packagingImageUrl: null,
      packagingGeneratedAt: null,
      isDemo: true,
      skus: skus.filter((s) => s.productId === p[0]),
    }))
    .sort((a, b) => a.productCode.localeCompare(b.productCode));

  const prodById = new Map(finishedProducts.map((p) => [p.id, p]));

  const bomTuples: Array<[string, string, number]> = [
    ['prod-01', 'rm-01', 280], ['prod-01', 'rm-05', 34], ['prod-01', 'rm-07', 2.2], ['prod-01', 'rm-16', 0.8],
    ['prod-02', 'rm-01', 275], ['prod-02', 'rm-05', 34], ['prod-02', 'rm-08', 6.5], ['prod-02', 'rm-16', 0.8],
    ['prod-03', 'rm-01', 275], ['prod-03', 'rm-05', 34], ['prod-03', 'rm-09', 6.2], ['prod-03', 'rm-16', 0.8],
    ['prod-04', 'rm-01', 275], ['prod-04', 'rm-05', 34], ['prod-04', 'rm-08', 7.0], ['prod-04', 'rm-16', 0.8],
    ['prod-05', 'rm-01', 275], ['prod-05', 'rm-05', 34], ['prod-05', 'rm-09', 6.8], ['prod-05', 'rm-16', 0.8],
    ['prod-06', 'rm-02', 64], ['prod-06', 'rm-06', 24], ['prod-06', 'rm-05', 14], ['prod-06', 'rm-16', 0.6],
    ['prod-07', 'rm-02', 56], ['prod-07', 'rm-10', 22], ['prod-07', 'rm-06', 20], ['prod-07', 'rm-16', 0.6],
    ['prod-08', 'rm-02', 55], ['prod-08', 'rm-11', 9], ['prod-08', 'rm-06', 24], ['prod-08', 'rm-10', 14],
    ['prod-09', 'rm-02', 54], ['prod-09', 'rm-06', 28], ['prod-09', 'rm-10', 16], ['prod-09', 'rm-16', 0.6],
    ['prod-10', 'rm-02', 52], ['prod-10', 'rm-12', 18], ['prod-10', 'rm-06', 22], ['prod-10', 'rm-10', 12],
    ['prod-11', 'rm-03', 48], ['prod-11', 'rm-01', 42], ['prod-11', 'rm-05', 30], ['prod-11', 'rm-08', 4.5],
    ['prod-12', 'rm-03', 40], ['prod-12', 'rm-04', 18], ['prod-12', 'rm-13', 14], ['prod-12', 'rm-06', 12], ['prod-12', 'rm-05', 26],
    ['prod-13', 'rm-03', 44], ['prod-13', 'rm-13', 20], ['prod-13', 'rm-05', 28], ['prod-13', 'rm-08', 5.5],
    ['prod-14', 'rm-03', 68], ['prod-14', 'rm-05', 28], ['prod-14', 'rm-07', 2.4], ['prod-14', 'rm-16', 0.6],
    ['prod-15', 'rm-03', 66], ['prod-15', 'rm-05', 30], ['prod-15', 'rm-08', 4.2], ['prod-15', 'rm-16', 0.6],
    ['prod-16', 'rm-13', 96], ['prod-16', 'rm-07', 3.0], ['prod-16', 'rm-16', 0.5],
    ['prod-17', 'rm-13', 76], ['prod-17', 'rm-03', 16], ['prod-17', 'rm-08', 5.5], ['prod-17', 'rm-05', 8],
    ['prod-18', 'rm-14', 96], ['prod-18', 'rm-07', 2.6], ['prod-18', 'rm-16', 0.5],
    ['prod-19', 'rm-14', 92], ['prod-19', 'rm-09', 6.0], ['prod-19', 'rm-16', 0.5],
    ['prod-20', 'rm-15', 90], ['prod-20', 'rm-08', 5.4], ['prod-20', 'rm-05', 5.0], ['prod-20', 'rm-16', 0.5],
  ];

  const bomItems: BomItem[] = bomTuples.map((row, idx) => ({
    id: `bom-${idx + 1}`,
    productId: row[0],
    productName: prodById.get(row[0])?.name ?? '',
    rawMaterialId: row[1],
    rawMaterialName: rmById.get(row[1])?.name ?? '',
    unit: rmById.get(row[1])?.unit ?? 'kg',
    qtyPer100Kg: row[2],
  }));

  const woTuples: Array<[string, string, string, number, number, number, number, WorkOrder['stage'], string, string, string, string | null]> = [
    ['wo-01', 'WO-2026-401', skuIdsByProd['prod-01'][0], 1800, 1765, 35, 1.9, 'Completed', '2026-12-05', '2026-12-06', 'Priya Kulkarni', null],
    ['wo-02', 'WO-2026-402', skuIdsByProd['prod-02'][0], 2000, 1180, 42, 3.4, 'Seasoning & Blending', '2026-12-08', '2026-12-10', 'Priya Kulkarni', null],
    ['wo-03', 'WO-2026-403', skuIdsByProd['prod-07'][0], 1500, 920, 26, 2.7, 'Cooling & QC', '2026-12-08', '2026-12-09', 'Neha Chavan', null],
    ['wo-04', 'WO-2026-404', skuIdsByProd['prod-11'][0], 1200, 740, 28, 3.6, 'Packaging', '2026-12-07', '2026-12-09', 'Priya Kulkarni', null],
    ['wo-05', 'WO-2026-405', skuIdsByProd['prod-08'][0], 1400, 310, 14, 4.3, 'Delayed', '2026-12-06', '2026-12-08', 'Neha Chavan', 'Dutch-Process Cocoa Powder stock below batch requirement (95 kg available vs 115 kg needed).'],
    ['wo-06', 'WO-2026-406', skuIdsByProd['prod-17'][0], 1600, 620, 19, 3.0, 'Frying / Baking', '2026-12-09', '2026-12-11', 'Omkar Shinde', null],
    ['wo-07', 'WO-2026-407', skuIdsByProd['prod-20'][0], 1000, 0, 0, 0, 'Planned', '2026-12-11', '2026-12-12', 'Priya Kulkarni', null],
    ['wo-08', 'WO-2026-408', skuIdsByProd['prod-04'][1], 900, 882, 18, 2.0, 'Completed', '2026-12-03', '2026-12-04', 'Priya Kulkarni', null],
  ];

  const workOrders: WorkOrder[] = woTuples
    .map((w) => {
      const sku = skuById.get(w[2]);
      return {
        id: w[0],
        orderNumber: w[1],
        skuId: w[2],
        skuCode: sku?.skuCode ?? '',
        productName: sku?.productName ?? '',
        packSizeLabel: sku?.packSizeLabel ?? '',
        plannedQty: w[3],
        producedQty: w[4],
        wastageQty: w[5],
        wastagePct: w[6],
        stage: w[7],
        scheduledStart: w[8],
        scheduledEnd: w[9],
        supervisorName: w[10],
        materialShortageNote: w[11],
        isDemo: true,
      };
    })
    .sort((a, b) => b.scheduledStart.localeCompare(a.scheduledStart));

  const batchById = new Map(batches.map((b) => [b.id, b]));
  const qcTuples: Array<[string, string, string, string, string, number, number, boolean, boolean, number, QualityInspection['result'], string]> = [
    ['qc-01', 'QC-2026-301', 'bat-002', 'Meera Joshi', '2026-12-05', 1.8, 94, true, true, 1.9, 'Approved', 'Uniform golden colour, crisp texture, nitrogen flush verified at 98.4%.'],
    ['qc-02', 'QC-2026-302', 'bat-008', 'Meera Joshi', '2026-12-06', 1.9, 91, true, true, 2.4, 'Approved', 'Masala seasoning dispersion meets target spec.'],
    ['qc-03', 'QC-2026-303', 'bat-901', 'Rajeshwar Pawar', '2026-12-07', 3.7, 71, false, true, 6.1, 'Rejected', 'Moisture exceeded 2.5% limit and nitrogen seal leak detected on 4/20 sample pouches.'],
    ['qc-04', 'QC-2026-304', 'bat-902', 'Meera Joshi', '2026-12-08', 2.8, 84, true, true, 5.2, 'Hold', 'Edge breakage above 4.5% wastage threshold; awaiting packaging line sign-off.'],
    ['qc-05', 'QC-2026-305', 'bat-026', 'Rajeshwar Pawar', '2026-12-04', 2.1, 93, true, true, 2.1, 'Approved', 'Aloo Bhujia oil absorption within 26% ceiling.'],
    ['qc-06', 'QC-2026-306', 'bat-038', 'Meera Joshi', '2026-12-06', 1.6, 95, true, true, 1.5, 'Approved', 'Salted Peanuts aflatoxin screen clear; roast profile optimal.'],
  ];

  const qualityInspections: QualityInspection[] = qcTuples
    .map((q) => {
      const b = batchById.get(q[2]);
      return {
        id: q[0],
        inspectionCode: q[1],
        batchId: q[2],
        batchCode: b?.batchCode ?? q[2],
        productName: b?.productName ?? '',
        inspectedBy: q[3],
        inspectionDate: q[4],
        moisturePct: q[5],
        crispnessScore: q[6],
        packagingSealOk: q[7],
        hygienePass: q[8],
        wastagePct: q[9],
        result: q[10],
        remarks: q[11],
        isDemo: true,
      };
    })
    .sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate));

  const custTuples: Array<[string, string, string, Customer['segment'], string, string, string, string, number, number, string]> = [
    ['cust-01', 'CUST-01', 'Deccan Fresh Mart Pvt Ltd', 'Supermarket Chain', 'Pune, Maharashtra, India', 'Rohan Phadke', '+91 XXXXX XXXXX', 'buying@deccanfresh.example', 500000, 62400, '2026-12-07'],
    ['cust-02', 'CUST-02', 'Sahyadri Supermart Distributors', 'Regional Distributor', 'Pune, Maharashtra, India', 'Sanjay Gadgil', '+91 XXXXX XXXXX', 'orders@sahyadrisuper.example', 650000, 128500, '2026-12-04'],
    ['cust-03', 'CUST-03', 'Peshwa Wholesale Agencies', 'Wholesale Kirana', 'Pune, Maharashtra, India', 'Amitabh Patwardhan', '+91 XXXXX XXXXX', 'peshwa.agencies@example.com', 400000, 0, '2026-12-08'],
    ['cust-04', 'CUST-04', 'Western Ghats Retail Chain', 'Supermarket Chain', 'Nashik, Maharashtra, India', 'Deepali Deshmukh', '+91 XXXXX XXXXX', 'supply@westernghatsretail.example', 550000, 84000, '2026-12-06'],
    ['cust-05', 'CUST-05', 'Kolhapur Mahalaxmi Traders', 'Regional Distributor', 'Kolhapur, Maharashtra, India', 'Ganesh Chougule', '+91 XXXXX XXXXX', 'mahalaxmi.traders@example.com', 450000, 48000, '2026-12-02'],
    ['cust-06', 'CUST-06', 'Hinjewadi TechPark Canteens', 'Institutional Buyer', 'Pune, Maharashtra, India', 'Swati Marathe', '+91 XXXXX XXXXX', 'procurement@techparkfood.example', 300000, 29400, '2026-12-05'],
    ['cust-07', 'CUST-07', 'Satara Agro & Kirana Hub', 'Wholesale Kirana', 'Satara, Maharashtra, India', 'Pravin Jagtap', '+91 XXXXX XXXXX', 'satara.hub@example.com', 350000, 0, '2026-11-26'],
    ['cust-08', 'CUST-08', 'Navi Mumbai Express Grocers', 'Supermarket Chain', 'Navi Mumbai, Maharashtra, India', 'Kunal Rane', '+91 XXXXX XXXXX', 'ops@nmexpressgrocers.example', 700000, 96000, '2026-12-08'],
  ];

  const customers: Customer[] = custTuples
    .map((c) => ({
      id: c[0],
      customerCode: c[1],
      name: c[2],
      segment: c[3],
      city: c[4],
      contactPerson: c[5],
      phone: c[6],
      email: c[7],
      creditLimit: c[8],
      outstandingBalance: c[9],
      lastOrderDate: c[10],
      isDemo: true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const custById = new Map(customers.map((c) => [c.id, c]));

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

  let soiIdx = 1;
  const salesOrders: SalesOrder[] = ordersSeed
    .map((o) => {
      let rev = 0;
      let cogs = 0;
      const items: SalesOrderItem[] = [];
      for (const line of o.lines) {
        const skuId = skuIdsByProd[line.prodId][line.skuIdx] ?? skuIdsByProd[line.prodId][0];
        const sku = skuById.get(skuId)!;
        rev += line.qty * sku.sellingPrice;
        cogs += line.qty * sku.manufacturingCost;
        const firstBatch = batches.find((b) => b.skuId === skuId);
        items.push({
          id: `soi-${soiIdx++}`,
          orderId: o.id,
          skuId,
          skuCode: sku.skuCode,
          productName: sku.productName,
          packSizeLabel: sku.packSizeLabel,
          quantity: line.qty,
          unitPrice: sku.sellingPrice,
          unitCost: sku.manufacturingCost,
          allocatedBatchCode: firstBatch?.batchCode ?? 'B26-FEFO',
        });
      }
      rev = Math.round(rev * 100) / 100;
      cogs = Math.round(cogs * 100) / 100;
      const cash = Math.round(rev * o.cashRatio * 100) / 100;
      const paymentStatus: SalesOrder['paymentStatus'] =
        cash >= rev ? 'Paid' : o.dueDate < STANDALONE_TODAY_ISO ? 'Overdue' : cash > 0 ? 'Partial' : 'Unpaid';
      const cust = custById.get(o.custId)!;
      return {
        id: o.id,
        orderNumber: o.num,
        customerId: o.custId,
        customerName: cust.name,
        customerCity: cust.city,
        orderDate: o.orderDate,
        dueDate: o.dueDate,
        deliveryDate: o.deliveryDate,
        status: o.status,
        totalRevenue: rev,
        totalCogs: cogs,
        cashReceived: cash,
        paymentStatus,
        dispatchVehicle: o.vehicle,
        routeZone: o.route,
        items,
        isDemo: true,
      };
    })
    .sort((a, b) => b.orderDate.localeCompare(a.orderDate));

  const poTuples: Array<[string, string, string, string, number, string, number, string, string, PurchaseOrder['status'], PurchaseOrder['paymentStatus']]> = [
    ['po-01', 'PO-2026-801', 'sup-01', 'rm-01', 2500, 'kg', 24.5, '2026-12-02', '2026-12-06', 'Received', 'Paid'],
    ['po-02', 'PO-2026-802', 'sup-02', 'rm-02', 1800, 'kg', 38.0, '2026-11-24', '2026-12-01', 'Received', 'Overdue'],
    ['po-03', 'PO-2026-803', 'sup-03', 'rm-05', 1000, 'L', 134.0, '2026-12-03', '2026-12-07', 'Received', 'Pending'],
    ['po-04', 'PO-2026-804', 'sup-04', 'rm-08', 220, 'kg', 310.0, '2026-12-06', '2026-12-10', 'Ordered', 'Pending'],
    ['po-05', 'PO-2026-805', 'sup-05', 'rm-11', 150, 'kg', 640.0, '2026-12-04', '2026-12-08', 'Delayed', 'Pending'],
    ['po-06', 'PO-2026-806', 'sup-07', 'rm-16', 25, 'rolls', 3850.0, '2026-11-18', '2026-11-26', 'Received', 'Overdue'],
    ['po-07', 'PO-2026-807', 'sup-06', 'rm-13', 900, 'kg', 118.0, '2026-12-05', '2026-12-11', 'Ordered', 'Pending'],
  ];

  const purchaseOrders: PurchaseOrder[] = poTuples
    .map((po) => ({
      id: po[0],
      poNumber: po[1],
      supplierId: po[2],
      supplierName: supById.get(po[2])?.name ?? '',
      rawMaterialId: po[3],
      rawMaterialName: rmById.get(po[3])?.name ?? '',
      quantity: po[4],
      unit: po[5],
      unitCost: po[6],
      totalAmount: Math.round(po[4] * po[6] * 100) / 100,
      orderDate: po[7],
      expectedDate: po[8],
      status: po[9],
      paymentStatus: po[10],
      isDemo: true,
    }))
    .sort((a, b) => b.orderDate.localeCompare(a.orderDate));

  const budgets: DepartmentBudget[] = [
    { department: 'Administration', monthlyBudget: 180000 },
    { department: 'Production', monthlyBudget: 240000 },
    { department: 'Quality Control', monthlyBudget: 95000 },
    { department: 'Inventory and Warehouse', monthlyBudget: 135000 },
    { department: 'Sales and Marketing', monthlyBudget: 145000 },
    { department: 'Finance and Accounts', monthlyBudget: 85000 },
    { department: 'Procurement and Supply Chain', monthlyBudget: 90000 },
  ];

  const expenses: FinancialExpense[] = [
    { id: 'exp-01', expenseCode: 'EXP-2612-01', date: '2026-12-01', department: 'Production', category: 'Utilities & Power', description: 'Pune Plant 3-Phase Industrial Electricity Bill', amount: 92400, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-02', expenseCode: 'EXP-2612-02', date: '2026-12-02', department: 'Production', category: 'Machine Maintenance', description: 'Emergency Fryer Heat-Exchanger Overhaul & Bearings', amount: 158000, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-03', expenseCode: 'EXP-2612-03', date: '2026-12-03', department: 'Inventory and Warehouse', category: 'Logistics & Diesel', description: 'Pune-Nashik-Kolhapur Fleet Diesel & Fastag Settlement', amount: 64500, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-04', expenseCode: 'EXP-2612-04', date: '2026-12-04', department: 'Quality Control', category: 'Facility & Compliance', description: 'FSSAI External Microbiology & Oil Peroxide Lab Testing', amount: 28500, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-05', expenseCode: 'EXP-2612-05', date: '2026-12-05', department: 'Sales and Marketing', category: 'Marketing & Trade', description: 'Pune Supermarket Display Stands & Retail Margins', amount: 74000, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-06', expenseCode: 'EXP-2612-06', date: '2026-12-05', department: 'Administration', category: 'Facility & Compliance', description: 'Plant Water Charges, Security & Housekeeping Contract', amount: 52000, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-07', expenseCode: 'EXP-2612-07', date: '2026-12-06', department: 'Inventory and Warehouse', category: 'Packaging Overhead', description: 'Nitrogen Gas Cylinders & Stretch Wrap Consumables', amount: 36800, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-08', expenseCode: 'EXP-2612-08', date: '2026-12-07', department: 'Finance and Accounts', category: 'Facility & Compliance', description: 'GST Filing, Statutory Audit Retainer & Bank Charges', amount: 24000, paymentStatus: 'Paid', isDemo: true },
    { id: 'exp-09', expenseCode: 'EXP-2612-09', date: '2026-12-07', department: 'Procurement and Supply Chain', category: 'Logistics & Diesel', description: 'Inbound Weighbridge & Cold-Chain Freight', amount: 41200, paymentStatus: 'Pending', isDemo: true },
    { id: 'exp-10', expenseCode: 'EXP-2612-10', date: '2026-12-08', department: 'Production', category: 'Utilities & Power', description: 'PNG Industrial Cooking Gas & Boiler Fuel', amount: 38500, paymentStatus: 'Pending', isDemo: true },
    { id: 'exp-11', expenseCode: 'EXP-2612-11', date: '2026-12-01', department: 'Administration', category: 'Payroll', description: 'Monthly Plant & Staff Payroll Disbursement (Summary)', amount: 168000, paymentStatus: 'Paid', isDemo: true },
  ];
  expenses.sort((a, b) => b.date.localeCompare(a.date));

  const soById = new Map(salesOrders.map((s) => [s.id, s]));
  const dispatches: WarehouseDispatch[] = [
    { id: 'dsp-01', dispatchCode: 'DSP-2612-01', salesOrderId: 'so-14', orderNumber: soById.get('so-14')?.orderNumber ?? 'SO-2026-1204', customerName: soById.get('so-14')?.customerName ?? '', route: 'Pune West Corridor', vehicleNumber: 'MH-12-XX-XXXX', driverName: 'Ramesh Yadav', warehouseZone: 'Dispatch Bay 1', scheduledDate: '2026-12-09', status: 'In Transit', isDemo: true },
    { id: 'dsp-02', dispatchCode: 'DSP-2612-02', salesOrderId: 'so-12', orderNumber: soById.get('so-12')?.orderNumber ?? 'SO-2026-1202', customerName: soById.get('so-12')?.customerName ?? '', route: 'NH48 Satara-Kolhapur', vehicleNumber: 'MH-12-XX-XXXX', driverName: 'Santosh Kale', warehouseZone: 'Dispatch Bay 2', scheduledDate: '2026-12-07', status: 'Delayed', isDemo: true },
    { id: 'dsp-03', dispatchCode: 'DSP-2612-03', salesOrderId: 'so-13', orderNumber: soById.get('so-13')?.orderNumber ?? 'SO-2026-1203', customerName: soById.get('so-13')?.customerName ?? '', route: 'Mumbai Expressway', vehicleNumber: 'MH-12-XX-XXXX', driverName: 'Deepak Bhosale', warehouseZone: 'Dispatch Bay 1', scheduledDate: '2026-12-10', status: 'Scheduled', isDemo: true },
    { id: 'dsp-04', dispatchCode: 'DSP-2612-04', salesOrderId: 'so-11', orderNumber: soById.get('so-11')?.orderNumber ?? 'SO-2026-1201', customerName: soById.get('so-11')?.customerName ?? '', route: 'Pune-Nashik Highway', vehicleNumber: 'MH-12-XX-XXXX', driverName: 'Santosh Kale', warehouseZone: 'Dispatch Bay 2', scheduledDate: '2026-12-04', status: 'Delivered', isDemo: true },
  ];
  dispatches.sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));

  const stockMovements: StockMovement[] = [
    { id: 'mov-05', itemType: 'finished_sku', itemId: skuIdsByProd['prod-01'][0], itemName: 'Classic Salted Chips (50g)', movementType: 'Sales Dispatch', quantityDelta: -1100, unitCost: 11.4, referenceCode: 'SO-2026-1204', createdAt: '2026-12-08T06:45:00Z', performedBy: 'Siddharth Patil', isDemo: true },
    { id: 'mov-06', itemType: 'finished_sku', itemId: skuIdsByProd['prod-04'][0], itemName: 'Tomato Chips (50g)', movementType: 'Sales Dispatch', quantityDelta: -800, unitCost: 11.4, referenceCode: 'SO-2026-1204', createdAt: '2026-12-08T06:45:00Z', performedBy: 'Siddharth Patil', isDemo: true },
    { id: 'mov-02', itemType: 'raw_material', itemId: 'rm-05', itemName: 'Refined Sunflower & Palmolein Cooking Oil', movementType: 'Purchase GRN', quantityDelta: 1000, unitCost: 134.0, referenceCode: 'PO-2026-803', createdAt: '2026-12-07T11:30:00Z', performedBy: 'Kavita Bhosale', isDemo: true },
    { id: 'mov-04', itemType: 'finished_sku', itemId: skuIdsByProd['prod-01'][0], itemName: 'Classic Salted Chips (50g)', movementType: 'Production Output', quantityDelta: 1765, unitCost: 11.4, referenceCode: 'WO-2026-401', createdAt: '2026-12-06T16:10:00Z', performedBy: 'Priya Kulkarni', isDemo: true },
    { id: 'mov-01', itemType: 'raw_material', itemId: 'rm-01', itemName: 'Fresh Chipping Potatoes (LR Grade)', movementType: 'Purchase GRN', quantityDelta: 2500, unitCost: 24.5, referenceCode: 'PO-2026-801', createdAt: '2026-12-06T09:15:00Z', performedBy: 'Kavita Bhosale', isDemo: true },
    { id: 'mov-03', itemType: 'raw_material', itemId: 'rm-01', itemName: 'Fresh Chipping Potatoes (LR Grade)', movementType: 'Production Issue', quantityDelta: -650, unitCost: 24.5, referenceCode: 'WO-2026-401', createdAt: '2026-12-05T07:30:00Z', performedBy: 'Priya Kulkarni', isDemo: true },
  ];

  const workflowRules: WorkflowRule[] = [
    { id: 'wf-01', name: 'Auto-Flag Low Raw Material Reorder', triggerType: 'Inventory Threshold', conditionSummary: 'Raw material stock <= minimum safety stock', automatedAction: 'Generate Critical/High Alert & Draft Reorder Quantity', department: 'Procurement and Supply Chain', enabled: true, lastTriggeredAt: '2026-12-09T07:00:00Z', executionsCount: 14 },
    { id: 'wf-02', name: 'FEFO Batch Priority & Expiry Lock', triggerType: 'Batch Expiry Monitor', conditionSummary: 'Batch expires within 15 days or past expiry date', automatedAction: 'Block expired dispatch, prioritize earliest-expiry lot', department: 'Inventory and Warehouse', enabled: true, lastTriggeredAt: '2026-12-09T07:00:00Z', executionsCount: 29 },
    { id: 'wf-03', name: 'QC Wastage & Rejection Quarantine', triggerType: 'Quality Inspection Hook', conditionSummary: 'QC result Rejected/Hold or wastage > 4.5%', automatedAction: 'Quarantine batch from FEFO pool & alert QA Lead', department: 'Quality Control', enabled: true, lastTriggeredAt: '2026-12-08T16:20:00Z', executionsCount: 6 },
    { id: 'wf-04', name: 'Shift Attendance Missing Check-In Escalation', triggerType: 'Attendance Schedule', conditionSummary: 'Active employee unchecked-in past shift start', automatedAction: 'Notify HR & employee portal for regularization', department: 'Administration', enabled: true, lastTriggeredAt: '2026-12-09T09:30:00Z', executionsCount: 11 },
    { id: 'wf-05', name: 'Accounts Receivable Overdue Escalation', triggerType: 'Finance Due-Date Watch', conditionSummary: 'Invoice balance > 0 past payment due date', automatedAction: 'Flag overdue customer account & pause credit expansion', department: 'Finance and Accounts', enabled: true, lastTriggeredAt: '2026-12-09T08:00:00Z', executionsCount: 9 },
    { id: 'wf-06', name: 'Department Monthly Budget Guardrail', triggerType: 'Expense Ledger Rule', conditionSummary: 'Department spend > 100% of monthly budget or > 2.2x avg', automatedAction: 'Alert Owner Portal Finance & require sign-off', department: 'Finance and Accounts', enabled: true, lastTriggeredAt: '2026-12-08T18:10:00Z', executionsCount: 4 },
    { id: 'wf-07', name: 'Slow-Moving SKU Trade Clearance Alert', triggerType: 'Sales Velocity Watch', conditionSummary: 'Finished SKU unsold > 45 days with positive stock', automatedAction: 'Recommend distributor bundle promo to Sales Manager', department: 'Sales and Marketing', enabled: true, lastTriggeredAt: '2026-12-09T07:00:00Z', executionsCount: 3 },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'AUD-SEED-1',
      timestamp: '2026-12-09T08:00:00Z',
      actor: 'System Seed',
      portal: 'System Engine',
      action: 'DEMO_DATASET_INITIALIZED',
      entityType: 'database',
      entityId: 'nutriva_foods_browser_store',
      details: 'Initialized realistic Pune demo dataset across all 20 products, 44 SKUs, 17 raw materials, and 7 departments.',
    },
  ];

  const state: StandaloneErpState = {
    version: 1,
    todayIso: STANDALONE_TODAY_ISO,
    settings,
    employees,
    attendance,
    tasks,
    leaveRequests,
    payslips,
    announcements,
    suppliers,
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
    purchaseOrders,
    expenses,
    budgets,
    dispatches,
    workflowRules,
    notifications: [],
    auditLogs,
  };

  syncStandaloneNotifications(state);
  return state;
}
