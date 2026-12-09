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
import {
  buildDeterministicBiFallback,
  buildStandaloneAiSnapshot,
  handleStandaloneApiRequest,
} from './standaloneStore';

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

let resolvedBackendMode: 'unknown' | 'server' | 'standalone' = 'unknown';

export function isStandaloneMode(): boolean {
  return resolvedBackendMode === 'standalone';
}

export function resetBackendModeForTests(): void {
  resolvedBackendMode = 'unknown';
}

function isStaticFallbackResponse(res: Response): boolean {
  if (res.status === 404 || res.status === 405) return true;
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return true;
  return false;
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
  if (resolvedBackendMode === 'standalone') {
    return handleStandaloneApiRequest<T>(url, options);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: options?.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Portal': options?.portal ?? 'Owner Portal',
        'X-Actor': options?.actor ?? 'Vikram Deshmukh',
      },
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkErr) {
    // If initial bootstrap fails due to unreachable API server on static hosting, fall back cleanly
    if (resolvedBackendMode === 'unknown' && url.split('?')[0] === '/api/bootstrap') {
      resolvedBackendMode = 'standalone';
      return handleStandaloneApiRequest<T>(url, options);
    }
    throw networkErr;
  }

  if (resolvedBackendMode === 'unknown' && url.split('?')[0] === '/api/bootstrap' && isStaticFallbackResponse(res)) {
    resolvedBackendMode = 'standalone';
    return handleStandaloneApiRequest<T>(url, options);
  }

  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 && !contentType.includes('application/json')) {
    resolvedBackendMode = 'standalone';
    return handleStandaloneApiRequest<T>(url, options);
  }

  if (res.ok && contentType.includes('application/json') && resolvedBackendMode === 'unknown') {
    resolvedBackendMode = 'server';
  }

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
  if (resolvedBackendMode === 'standalone') {
    // Try Vercel Serverless Function /api/ai/analyze first (uses server-side GEMINI_API_KEY if configured)
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Portal': 'Owner Portal',
          'X-Actor': 'Vikram Deshmukh',
        },
        body: JSON.stringify({ ...payload, snapshot: buildStandaloneAiSnapshot() }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        return (await res.json()) as AiAnalysisResponse;
      }
    } catch {
      // Fall through to deterministic ERP analytics engine below
    }
    return buildDeterministicBiFallback(payload);
  }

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
