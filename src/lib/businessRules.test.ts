import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateFefoBatches,
  calculateFinancialSummary,
  calculateInventoryValueAtCost,
  checkBomAvailability,
  evaluateNotificationRules,
} from './businessRules';
import type { NotificationThresholds } from '../types/erp';

const DEFAULT_THRESHOLDS: NotificationThresholds = {
  expiryWarningDays: 15,
  unsoldAgeDays: 45,
  wastageThresholdPct: 4.5,
  lateCheckinCutoff: '09:15',
  unusualExpenseMultiplier: 2.2,
  overduePaymentGraceDays: 0,
};

test('inventory valuation strictly uses recorded unit cost and ignores negative quantities', () => {
  const result = calculateInventoryValueAtCost([
    { id: '1', name: 'Potatoes', quantity: 500, unitCost: 24 },
    { id: '2', name: 'Cooking Oil', quantity: 200, unitCost: 132.5 },
    { id: '3', name: 'Invalid Negative', quantity: -10, unitCost: 100 },
  ]);
  assert.equal(result.totalValueAtCost, 38500);
  assert.equal(result.items[2].valueAtCost, 0);
});

test('financial summary distinguishes revenue from cash received and gates profit when data is incomplete', () => {
  const partial = calculateFinancialSummary(
    [
      { status: 'Delivered', totalRevenue: 100000, totalCogs: 62000, cashReceived: 70000 },
      { status: 'Cancelled', totalRevenue: 50000, totalCogs: 30000, cashReceived: 0 },
    ],
    null
  );
  assert.equal(partial.totalRevenue, 100000);
  assert.equal(partial.cashReceived, 70000);
  assert.equal(partial.accountsReceivable, 30000);
  assert.equal(partial.profitAvailable, false);
  assert.equal(partial.netProfit, null);

  const complete = calculateFinancialSummary(
    [{ status: 'Delivered', totalRevenue: 100000, totalCogs: 62000, cashReceived: 70000 }],
    [{ amount: 18000 }]
  );
  assert.equal(complete.profitAvailable, true);
  assert.equal(complete.grossProfit, 38000);
  assert.equal(complete.netProfit, 20000);
  assert.equal(complete.grossMarginPct, 38);
});

test('FEFO allocation picks earliest non-expired approved batch first and blocks negative stock', () => {
  const batches = [
    { id: 'b-late', batchCode: 'B-LATE', expiryDate: '2027-03-01', availableQty: 100, unitCost: 12, qcStatus: 'Approved' as const },
    { id: 'b-expired', batchCode: 'B-EXP', expiryDate: '2026-12-01', availableQty: 80, unitCost: 12, qcStatus: 'Approved' as const },
    { id: 'b-quar', batchCode: 'B-QUAR', expiryDate: '2026-12-20', availableQty: 80, unitCost: 12, qcStatus: 'Quarantined' as const },
    { id: 'b-soon', batchCode: 'B-SOON', expiryDate: '2026-12-25', availableQty: 40, unitCost: 11.5, qcStatus: 'Approved' as const },
  ];

  const ok = allocateFefoBatches(batches, 70, '2026-12-09');
  assert.equal(ok.ok, true);
  assert.equal(ok.allocations.length, 2);
  assert.equal(ok.allocations[0].batchCode, 'B-SOON');
  assert.equal(ok.allocations[0].allocatedQty, 40);
  assert.equal(ok.allocations[1].batchCode, 'B-LATE');
  assert.equal(ok.allocations[1].allocatedQty, 30);

  const blocked = allocateFefoBatches(batches, 150, '2026-12-09');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.totalAvailable, 140);
});

test('BOM check detects exact raw material shortages before production', () => {
  const res = checkBomAvailability(
    [
      { rawMaterialId: 'rm1', rawMaterialName: 'Potatoes', qtyPer100Kg: 120, availableQty: 200, unit: 'kg' },
      { rawMaterialId: 'rm2', rawMaterialName: 'Refined Oil', qtyPer100Kg: 35, availableQty: 50, unit: 'L' },
    ],
    200
  );
  assert.equal(res.ok, false);
  assert.equal(res.shortages.length, 2);
  assert.equal(res.shortages[0].shortfallQty, 40);
  assert.equal(res.shortages[1].shortfallQty, 20);
});

test('rule-based notification engine fires deduplicated alerts across inventory, expiry, QC, HR, and finance', () => {
  const alerts = evaluateNotificationRules({
    todayIso: '2026-12-09',
    thresholds: DEFAULT_THRESHOLDS,
    rawMaterials: [
      {
        id: 'rm1',
        code: 'RM-001',
        name: 'Fresh Potatoes',
        category: 'Produce',
        unit: 'kg',
        currentStock: 80,
        physicalAuditStock: 75,
        minStock: 100,
        unitCost: 24,
        supplierId: 'sup1',
        supplierName: 'Sahyadri Agro',
        lastRestocked: '2026-12-01',
        storageZone: 'Cold Store A',
        isDemo: true,
      },
    ],
    skus: [
      {
        id: 'sku1',
        productId: 'p1',
        productName: 'Classic Salted Chips',
        skuCode: 'NV-CSC-50G',
        packSizeLabel: '50g',
        packWeightGrams: 50,
        sellingPrice: 20,
        manufacturingCost: 11,
        currentStock: 120,
        physicalAuditStock: 120,
        minStock: 200,
        lastSoldDate: '2026-10-01',
        isDemo: true,
      },
    ],
    batches: [
      {
        id: 'b1',
        batchCode: 'NV-B-01',
        skuId: 'sku1',
        productName: 'Classic Salted Chips',
        workOrderId: null,
        manufactureDate: '2026-09-01',
        expiryDate: '2026-12-05',
        initialQty: 100,
        availableQty: 40,
        unitCost: 11,
        qcStatus: 'Approved',
        warehouseZone: 'Zone A',
        isDemo: true,
      },
    ],
    employees: [
      {
        id: 'e1',
        employeeCode: 'EMP-01',
        fullName: 'Rohan Patil',
        roleTitle: 'Operator',
        department: 'Production',
        email: 'rohan@nutriva.example',
        phone: '+91 XXXXX XXXXX',
        shift: 'Morning (07:00-15:30)',
        joiningDate: '2024-01-10',
        monthlySalary: 28000,
        status: 'Active',
        managerName: 'Priya',
        emergencyContact: '9822000002',
        isDemo: true,
      },
    ],
    attendance: [],
    tasks: [
      {
        id: 't1',
        title: 'Sanitize Fryer Line 2',
        description: 'Weekly deep clean',
        assignedToId: 'e1',
        assignedToName: 'Rohan Patil',
        department: 'Production',
        dueDate: '2026-12-07',
        priority: 'high',
        status: 'In Progress',
        progressPct: 40,
        isDemo: true,
      },
    ],
    leaveRequests: [],
    workOrders: [],
    inspections: [
      {
        id: 'qc1',
        inspectionCode: 'QC-101',
        batchId: 'b1',
        batchCode: 'NV-B-01',
        productName: 'Classic Salted Chips',
        inspectedBy: 'Meera Joshi',
        inspectionDate: '2026-12-08',
        moisturePct: 3.9,
        crispnessScore: 68,
        packagingSealOk: false,
        hygienePass: true,
        wastagePct: 6.2,
        result: 'Hold',
        remarks: 'Seal integrity failed sample check',
        isDemo: true,
      },
    ],
    salesOrders: [
      {
        id: 'so1',
        orderNumber: 'SO-1001',
        customerId: 'c1',
        customerName: 'Deccan Mart',
        orderDate: '2026-11-20',
        dueDate: '2026-12-01',
        deliveryDate: '2026-11-22',
        status: 'Delivered',
        totalRevenue: 45000,
        totalCogs: 26000,
        cashReceived: 15000,
        paymentStatus: 'Overdue',
        dispatchVehicle: 'MH-12-XX-XXXX',
        routeZone: 'Pune West',
        items: [],
        isDemo: true,
      },
    ],
    suppliers: [],
    purchaseOrders: [],
    expenses: [
      { id: 'ex1', expenseCode: 'EXP-1', date: '2026-12-02', department: 'Production', category: 'Utilities & Power', description: 'Power bill', amount: 160000, paymentStatus: 'Paid', isDemo: true },
    ],
    budgets: [{ department: 'Production', monthlyBudget: 120000 }],
  });

  const keys = new Set(alerts.map((a) => a.ruleKey));
  assert.equal(keys.size, alerts.length);
  assert.ok(keys.has('rm-low:rm1'));
  assert.ok(keys.has('rm-discrepancy:rm1'));
  assert.ok(keys.has('sku-low:sku1'));
  assert.ok(keys.has('sku-unsold:sku1'));
  assert.ok(keys.has('batch-expired:b1'));
  assert.ok(keys.has('att-missing:e1:2026-12-09'));
  assert.ok(keys.has('task-overdue:t1'));
  assert.ok(keys.has('qc-fail:qc1'));
  assert.ok(keys.has('qc-wastage:qc1'));
  assert.ok(keys.has('ar-overdue:so1'));
  assert.ok(keys.has('budget-overrun:Production'));
});
