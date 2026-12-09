export type Department =
  | 'Administration'
  | 'Production'
  | 'Quality Control'
  | 'Inventory and Warehouse'
  | 'Sales and Marketing'
  | 'Finance and Accounts'
  | 'Procurement and Supply Chain';

export const DEPARTMENTS: Department[] = [
  'Administration',
  'Production',
  'Quality Control',
  'Inventory and Warehouse',
  'Sales and Marketing',
  'Finance and Accounts',
  'Procurement and Supply Chain',
];

export type ProductCategory =
  | 'Potato Chips'
  | 'Biscuits and Cookies'
  | 'Namkeen and Mixtures'
  | 'Roasted Snacks';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Potato Chips',
  'Biscuits and Cookies',
  'Namkeen and Mixtures',
  'Roasted Snacks',
];

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export interface CompanySettings {
  companyName: string;
  tagline: string;
  location: string;
  gstin: string;
  fssaiLicense: string;
  officialLogoUrl: string | null;
  officialLogoUploadedAt: string | null;
  authMode: 'evaluation_open' | 'production_ready';
  thresholds: NotificationThresholds;
}

export interface NotificationThresholds {
  expiryWarningDays: number;
  unsoldAgeDays: number;
  wastageThresholdPct: number;
  lateCheckinCutoff: string;
  unusualExpenseMultiplier: number;
  overduePaymentGraceDays: number;
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  roleTitle: string;
  department: Department;
  email: string;
  phone: string;
  shift: 'Morning (07:00-15:30)' | 'General (09:00-17:30)' | 'Evening (15:00-23:30)';
  joiningDate: string;
  monthlySalary: number;
  status: 'Active' | 'On Leave' | 'Inactive';
  managerName: string;
  emergencyContact: string;
  isDemo: boolean;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName?: string;
  department?: Department;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  hoursWorked: number;
  status: 'Present' | 'Late' | 'Absent' | 'Half Day' | 'On Leave';
  notes: string;
  isDemo: boolean;
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  assignedToId: string;
  assignedToName?: string;
  department: Department;
  dueDate: string;
  priority: PriorityLevel;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Overdue';
  progressPct: number;
  isDemo: boolean;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName?: string;
  department?: Department;
  leaveType: 'Casual Leave' | 'Sick Leave' | 'Earned Leave';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  appliedAt: string;
  isDemo: boolean;
}

export interface PayslipRecord {
  id: string;
  employeeId: string;
  employeeName?: string;
  department?: Department;
  monthLabel: string;
  basicPay: number;
  hra: number;
  allowances: number;
  pfDeduction: number;
  taxDeduction: number;
  netPay: number;
  paymentStatus: 'Processed' | 'Scheduled';
  isDemo: boolean;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  department: Department | 'All Departments';
  publishedDate: string;
  author: string;
  priority: 'Important' | 'General';
  isDemo: boolean;
}

export interface RawMaterial {
  id: string;
  code: string;
  name: string;
  category: 'Produce' | 'Flour & Grains' | 'Oils & Dairy' | 'Spices & Sweeteners' | 'Nuts & Pulses' | 'Packaging';
  unit: 'kg' | 'L' | 'rolls' | 'cartons';
  currentStock: number;
  physicalAuditStock: number;
  minStock: number;
  unitCost: number;
  supplierId: string;
  supplierName?: string;
  lastRestocked: string;
  storageZone: string;
  isDemo: boolean;
}

export interface FinishedProduct {
  id: string;
  productCode: string;
  name: string;
  category: ProductCategory;
  shelfLifeDays: number;
  flavorProfile: string;
  packagingImageUrl: string | null;
  packagingGeneratedAt: string | null;
  isDemo: boolean;
  skus?: ProductSku[];
}

export interface ProductSku {
  id: string;
  productId: string;
  productName?: string;
  category?: ProductCategory;
  skuCode: string;
  packSizeLabel: string;
  packWeightGrams: number;
  sellingPrice: number;
  manufacturingCost: number;
  currentStock: number;
  physicalAuditStock: number;
  minStock: number;
  lastSoldDate: string;
  isDemo: boolean;
}

export interface ProductBatch {
  id: string;
  batchCode: string;
  skuId: string;
  skuCode?: string;
  productName?: string;
  packSizeLabel?: string;
  workOrderId: string | null;
  manufactureDate: string;
  expiryDate: string;
  initialQty: number;
  availableQty: number;
  unitCost: number;
  qcStatus: 'Approved' | 'Pending' | 'Quarantined' | 'Rejected';
  warehouseZone: string;
  isDemo: boolean;
}

export interface BomItem {
  id: string;
  productId: string;
  productName?: string;
  rawMaterialId: string;
  rawMaterialName?: string;
  unit?: string;
  qtyPer100Kg: number;
}

export interface WorkOrder {
  id: string;
  orderNumber: string;
  skuId: string;
  skuCode?: string;
  productName?: string;
  packSizeLabel?: string;
  plannedQty: number;
  producedQty: number;
  wastageQty: number;
  wastagePct: number;
  stage: 'Planned' | 'Frying / Baking' | 'Seasoning & Blending' | 'Cooling & QC' | 'Packaging' | 'Completed' | 'Delayed';
  scheduledStart: string;
  scheduledEnd: string;
  supervisorName: string;
  materialShortageNote: string | null;
  isDemo: boolean;
}

export interface QualityInspection {
  id: string;
  inspectionCode: string;
  batchId: string;
  batchCode?: string;
  productName?: string;
  inspectedBy: string;
  inspectionDate: string;
  moisturePct: number;
  crispnessScore: number;
  packagingSealOk: boolean;
  hygienePass: boolean;
  wastagePct: number;
  result: 'Approved' | 'Hold' | 'Rejected';
  remarks: string;
  isDemo: boolean;
}

export interface StockMovement {
  id: string;
  itemType: 'raw_material' | 'finished_sku';
  itemId: string;
  itemName: string;
  movementType: 'Purchase GRN' | 'Production Issue' | 'Production Output' | 'Sales Dispatch' | 'Customer Return' | 'Audit Adjustment';
  quantityDelta: number;
  unitCost: number;
  referenceCode: string;
  createdAt: string;
  performedBy: string;
  isDemo: boolean;
}

export interface Customer {
  id: string;
  customerCode: string;
  name: string;
  segment: 'Regional Distributor' | 'Supermarket Chain' | 'Institutional Buyer' | 'Wholesale Kirana';
  city: string;
  contactPerson: string;
  phone: string;
  email: string;
  creditLimit: number;
  outstandingBalance: number;
  lastOrderDate: string;
  isDemo: boolean;
}

export interface SalesOrderItem {
  id: string;
  orderId: string;
  skuId: string;
  skuCode?: string;
  productName?: string;
  packSizeLabel?: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  allocatedBatchCode: string | null;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName?: string;
  customerCity?: string;
  orderDate: string;
  dueDate: string;
  deliveryDate: string | null;
  status: 'Pending' | 'Packed' | 'Dispatched' | 'Delivered' | 'Delayed' | 'Returned' | 'Cancelled';
  totalRevenue: number;
  totalCogs: number;
  cashReceived: number;
  paymentStatus: 'Paid' | 'Partial' | 'Unpaid' | 'Overdue';
  dispatchVehicle: string | null;
  routeZone: string;
  items: SalesOrderItem[];
  isDemo: boolean;
}

export interface Supplier {
  id: string;
  supplierCode: string;
  name: string;
  city: string;
  category: string;
  contactPerson: string;
  phone: string;
  onTimeRatePct: number;
  qualityRating: number;
  payableBalance: number;
  paymentDueDate: string | null;
  isDemo: boolean;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName?: string;
  rawMaterialId: string;
  rawMaterialName?: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalAmount: number;
  orderDate: string;
  expectedDate: string;
  status: 'Ordered' | 'Received' | 'Delayed' | 'Cancelled';
  paymentStatus: 'Paid' | 'Pending' | 'Overdue';
  isDemo: boolean;
}

export interface FinancialExpense {
  id: string;
  expenseCode: string;
  date: string;
  department: Department;
  category: 'Utilities & Power' | 'Logistics & Diesel' | 'Machine Maintenance' | 'Packaging Overhead' | 'Marketing & Trade' | 'Facility & Compliance' | 'Payroll';
  description: string;
  amount: number;
  paymentStatus: 'Paid' | 'Pending';
  isDemo: boolean;
}

export interface DepartmentBudget {
  department: Department;
  monthlyBudget: number;
}

export interface WarehouseDispatch {
  id: string;
  dispatchCode: string;
  salesOrderId: string;
  orderNumber: string;
  customerName: string;
  route: string;
  vehicleNumber: string;
  driverName: string;
  warehouseZone: string;
  scheduledDate: string;
  status: 'Scheduled' | 'Loading' | 'In Transit' | 'Delivered' | 'Delayed';
  isDemo: boolean;
}

export interface WorkflowRule {
  id: string;
  name: string;
  triggerType: string;
  conditionSummary: string;
  automatedAction: string;
  department: Department;
  enabled: boolean;
  lastTriggeredAt: string | null;
  executionsCount: number;
}

export interface NotificationItem {
  id: string;
  ruleKey: string;
  category: string;
  title: string;
  description: string;
  relatedRecordType: string;
  relatedRecordId: string;
  relatedRecordLabel: string;
  date: string;
  priority: PriorityLevel;
  recommendedAction: string;
  status: 'unread' | 'read' | 'dismissed' | 'resolved';
  targetPortal: 'owner' | 'employee' | 'both';
  targetEmployeeId?: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  portal: 'Owner Portal' | 'Employee Portal' | 'System Engine';
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}

export interface AiRecommendation {
  title: string;
  category: string;
  recommendation: string;
  supportingEvidence: string;
  expectedImpact: string;
  confidence: 'High' | 'Medium' | 'Low';
  limitations: string;
  requiresHumanApproval: boolean;
}

export interface AiAnalysisResponse {
  summary: string;
  generatedAt: string;
  dataScope: string;
  modelUsed: string;
  insights: AiRecommendation[];
  metricsDisclaimer: string;
}
