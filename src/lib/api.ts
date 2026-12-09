import type {
  AiAnalysisResponse,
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
  PayslipRecord,
  ProductBatch,
  ProductSku,
  PurchaseOrder,
  QualityInspection,
  RawMaterial,
  SalesOrder,
  StockMovement,
  Supplier,
  TaskRecord,
  WarehouseDispatch,
  WorkOrder,
  WorkflowRule,
} from '../types/erp';
import type { FinancialSummaryResult, InventoryValuationSummary } from './businessRules';

export interface BootstrapPayload {
  todayIso: string;
  settings: CompanySettings;
  employees: Employee[];
  attendance: AttendanceRecord[];
  tasks: TaskRecord[];
  leaveRequests: LeaveRequest[];
  payslips: PayslipRecord[];
  announcements: AnnouncementRecord[];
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
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  expenses: FinancialExpense[];
  budgets: DepartmentBudget[];
  dispatches: WarehouseDispatch[];
  workflowRules: WorkflowRule[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  computed: {
    rawInventoryValuation: InventoryValuationSummary;
    finishedInventoryValuation: InventoryValuationSummary;
    totalInventoryValueAtCost: number;
    financialSummary: FinancialSummaryResult;
  };
}

export async function apiRequest<T = BootstrapPayload>(
  url: string,
  options?: {
    method?: string;
    body?: unknown;
    portal?: 'Owner Portal' | 'Employee Portal';
    actor?: string;
  }
): Promise<T> {
  const res = await fetch(url, {
    method: options?.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Portal': options?.portal ?? 'Owner Portal',
      'X-Actor': options?.actor ?? 'Vikram Deshmukh',
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function runAiAnalysis(payload: {
  mode: 'performance' | 'forecast' | 'inventory_production' | 'risks' | 'qa' | 'what_if';
  question?: string;
  whatIfScenario?: {
    demandGrowthPct?: number;
    rawMaterialCostDeltaPct?: number;
    wastageReductionPct?: number;
    targetCategory?: string;
  };
}): Promise<AiAnalysisResponse> {
  return apiRequest<AiAnalysisResponse>('/api/ai/analyze', {
    method: 'POST',
    body: payload,
    portal: 'Owner Portal',
    actor: 'Vikram Deshmukh',
  });
}

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Unavailable';
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function formatInrExact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Unavailable';
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
  const escapeCell = (v: string | number | boolean | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
