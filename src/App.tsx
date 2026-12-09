/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Factory,
  FileBarChart,
  FileSpreadsheet,
  IndianRupee,
  LayoutDashboard,
  Layers,
  Megaphone,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Sparkles,
  Truck,
  User,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { apiRequest, type BootstrapPayload } from './lib/api';
import { PortalEntryPage } from './components/PortalEntryPage';
import { ExecutiveDashboard } from './components/owner/ExecutiveDashboard';
import { BusinessAnalyticsView } from './components/owner/BusinessAnalyticsView';
import { AiIntelligenceView } from './components/owner/AiIntelligenceView';
import {
  BatchExpiryView,
  FinishedProductsView,
  RawMaterialsView,
  WipInventoryView,
} from './components/owner/InventoryModules';
import { ManufacturingView, QualityControlView } from './components/owner/ProductionQualityModules';
import {
  CrmView,
  FinancialView,
  ProcurementView,
  SalesOrdersView,
  WarehouseDistributionView,
} from './components/owner/CommercialFinanceModules';
import {
  AttendanceManagementView,
  HrManagementView,
  NotificationCentreView,
  ReportsDocumentsView,
  SettingsAdminView,
  WorkflowAutomationView,
} from './components/owner/HrOperationsModules';
import { EmployeePortalViews } from './components/employee/EmployeePortalViews';
import { Button, InlineBanner } from './components/ui/primitives';

type PortalType = 'owner' | 'employee';

const DEFAULT_OFFICIAL_LOGO = '/assets/aistudio/NUTRIVA_Foods_logo_08831fa3.png';

function resolveInitialPortal(): PortalType | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const p = params.get('portal');
  if (p === 'owner' || p === 'employee') return p;
  if (params.get('autostart') === '1') return 'owner';
  return null;
}

interface NavGroup {
  label: string;
  items: Array<{ id: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const OWNER_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Command & Intelligence',
    items: [
      { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard },
      { id: 'analytics', label: 'Business Analytics', icon: BarChart3 },
      { id: 'ai-bi', label: 'AI Intelligence', icon: Sparkles },
    ],
  },
  {
    label: 'Inventory & Manufacturing',
    items: [
      { id: 'raw-materials', label: 'Raw Materials', icon: Layers },
      { id: 'finished-products', label: 'Finished Products', icon: Package },
      { id: 'wip', label: 'Work-in-Progress', icon: Boxes },
      { id: 'batches', label: 'Batch & Expiry (FEFO)', icon: CalendarClock },
      { id: 'manufacturing', label: 'Manufacturing & BOM', icon: Factory },
      { id: 'quality', label: 'Quality Control', icon: ClipboardCheck },
    ],
  },
  {
    label: 'Commercial & Finance',
    items: [
      { id: 'crm', label: 'CRM & Customers', icon: Building2 },
      { id: 'sales', label: 'Sales & Orders', icon: ShoppingCart },
      { id: 'finance', label: 'Financial Management', icon: IndianRupee },
      { id: 'procurement', label: 'Suppliers & POs', icon: Briefcase },
      { id: 'warehouse', label: 'Warehouse & Fleet', icon: Truck },
    ],
  },
  {
    label: 'People, Alerts & Governance',
    items: [
      { id: 'hr', label: 'Employee & HR', icon: Users },
      { id: 'attendance', label: 'Attendance Register', icon: Clock },
      { id: 'workflows', label: 'Workflow Automation', icon: Workflow },
      { id: 'notifications', label: 'Warning Centre', icon: Bell },
      { id: 'reports', label: 'Reports & Documents', icon: FileBarChart },
      { id: 'settings', label: 'Settings & Brand', icon: Settings },
    ],
  },
];

const EMPLOYEE_NAV_GROUPS: NavGroup[] = [
  {
    label: 'My Workspace',
    items: [
      { id: 'emp-dashboard', label: 'Personal Dashboard', icon: LayoutDashboard },
      { id: 'emp-attendance', label: 'Check-In / Check-Out', icon: Clock },
      { id: 'emp-history', label: 'Attendance History', icon: CalendarClock },
      { id: 'emp-tasks', label: 'Assigned Tasks', icon: CheckSquare },
      { id: 'emp-leaves', label: 'Leave Applications', icon: Calendar },
    ],
  },
  {
    label: 'Compensation & Updates',
    items: [
      { id: 'emp-payslips', label: 'Salary & Payslips', icon: FileSpreadsheet },
      { id: 'emp-performance', label: 'Performance Overview', icon: BarChart3 },
      { id: 'emp-announcements', label: 'Announcements', icon: Megaphone },
      { id: 'emp-notifications', label: 'My Notifications', icon: Bell },
      { id: 'emp-profile', label: 'Profile & Settings', icon: User },
    ],
  },
];

export default function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [portal, setPortal] = useState<PortalType | null>(() => resolveInitialPortal());
  const [ownerModule, setOwnerModule] = useState('dashboard');
  const [employeeTab, setEmployeeTab] = useState('emp-dashboard');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('emp-02');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const fetchInitialData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const payload = await apiRequest<BootstrapPayload>('/api/bootstrap');
      setData(payload);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-nutriva-aurora flex items-center justify-center p-6">
        <div className="w-full max-w-md glass-stage rounded-2xl p-6 space-y-3">
          <img src={DEFAULT_OFFICIAL_LOGO} alt="NUTRIVA Foods" className="h-12 w-auto object-contain" />
          <div className="h-2.5 w-48 bg-emerald-900/15 rounded animate-pulse" />
          <div className="h-2.5 w-full bg-emerald-900/10 rounded animate-pulse" />
          <div className="text-xs text-slate-600 pt-1">Loading Pune manufacturing database...</div>
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-nutriva-aurora flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <InlineBanner tone="error" message={loadError || 'Unable to load application data.'} />
          <Button onClick={fetchInitialData}>Retry Connection</Button>
        </div>
      </div>
    );
  }

  if (!portal) {
    return <PortalEntryPage data={data} onSelectPortal={(selected) => setPortal(selected)} />;
  }

  const brandLogoUrl = data.settings.officialLogoUrl || DEFAULT_OFFICIAL_LOGO;
  const unreadOwnerAlerts = data.notifications.filter((n) => n.status === 'unread').length;
  const activeEmployee = data.employees.find((e) => e.id === selectedEmployeeId) ?? data.employees[0];
  const navGroups = portal === 'owner' ? OWNER_NAV_GROUPS : EMPLOYEE_NAV_GROUPS;
  const currentActiveId = portal === 'owner' ? ownerModule : employeeTab;
  const currentNavLabel =
    navGroups.flatMap((g) => g.items).find((i) => i.id === currentActiveId)?.label ?? 'Dashboard';

  const handleSelectNav = (id: string) => {
    if (portal === 'owner') setOwnerModule(id);
    else setEmployeeTab(id);
    setMobileMenuOpen(false);
  };

  const returnToPortalSelector = () => {
    setPortal(null);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full glass-sidebar text-emerald-50/90">
      {/* Official Brand Logo Lockup */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={returnToPortalSelector}
          aria-label="Return to portal selection"
          className="flex items-center rounded-lg bg-[#f8f8f6]/95 px-2.5 py-1 shadow-[0_6px_18px_rgba(0,0,0,0.22)] hover:bg-white transition-colors cursor-pointer"
        >
          <img
            src={brandLogoUrl}
            alt="NUTRIVA Foods"
            className="h-8 w-auto max-w-[148px] object-contain"
          />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden text-emerald-200/70 hover:text-white p-1 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Portal Indicator Strip */}
      <div className="px-4 py-2.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between text-xs shrink-0">
        <span className="font-semibold text-amber-200">
          {portal === 'owner' ? 'Owner Portal' : 'Employee Portal'}
        </span>
        <button
          type="button"
          onClick={returnToPortalSelector}
          className="text-emerald-200/75 hover:text-white transition-colors cursor-pointer"
        >
          Change
        </button>
      </div>

      {/* Navigation Groups */}
      <nav aria-label={portal === 'owner' ? 'Owner Portal Navigation' : 'Employee Portal Navigation'} className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold text-emerald-200/50 tracking-wide">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = currentActiveId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-emerald-500/25 via-teal-500/15 to-amber-400/10 text-white border border-emerald-300/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                          : 'text-emerald-100/70 hover:text-white hover:bg-white/[0.06] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-emerald-300/55'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadOwnerAlerts > 0 && (
                        <span className="font-mono text-[11px] text-amber-300 tabular-nums shrink-0">
                          {unreadOwnerAlerts}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Quiet Plant Footer */}
      <div className="px-4 py-3 border-t border-white/10 bg-black/15 text-[11px] text-emerald-200/55 shrink-0">
        <div className="text-emerald-50/90 font-medium">{data.settings.location}</div>
        <div>Demo + Live Database</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-nutriva-canvas text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-emerald-950/15 sticky top-0 h-screen no-print shadow-[4px_0_24px_rgba(7,34,22,0.08)]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-emerald-950/50 backdrop-blur-sm cursor-pointer"
          />
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Frosted Glass Sticky Top Bar */}
        <header className="h-14 bg-white/68 backdrop-blur-xl border-b border-white/85 shadow-[0_4px_20px_rgba(11,48,30,0.04)] px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-500 whitespace-nowrap hidden sm:inline">
                {portal === 'owner' ? 'Owner Portal' : 'Employee Portal'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={returnToPortalSelector}
              className="bg-white/80 backdrop-blur-xs"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Switch Portal</span>
            </Button>
            {portal === 'owner' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOwnerModule('notifications')}
                aria-label={`Open warning centre (${unreadOwnerAlerts} unread)`}
              >
                <Bell className="w-4 h-4 text-slate-700" aria-hidden="true" />
                <span className="font-mono text-xs tabular-nums text-slate-800">{unreadOwnerAlerts}</span>
              </Button>
            )}
          </div>
        </header>

        {/* Active Module Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {portal === 'owner' ? (
            <>
              {ownerModule === 'dashboard' && <ExecutiveDashboard data={data} onNavigate={setOwnerModule} />}
              {ownerModule === 'analytics' && <BusinessAnalyticsView data={data} />}
              {ownerModule === 'ai-bi' && <AiIntelligenceView data={data} />}
              {ownerModule === 'raw-materials' && <RawMaterialsView data={data} onRefresh={setData} />}
              {ownerModule === 'finished-products' && (
                <FinishedProductsView data={data} onRefresh={setData} onNavigate={setOwnerModule} />
              )}
              {ownerModule === 'wip' && <WipInventoryView data={data} onRefresh={setData} onNavigate={setOwnerModule} />}
              {ownerModule === 'batches' && <BatchExpiryView data={data} onRefresh={setData} />}
              {ownerModule === 'manufacturing' && <ManufacturingView data={data} onRefresh={setData} />}
              {ownerModule === 'quality' && <QualityControlView data={data} onRefresh={setData} />}
              {ownerModule === 'crm' && <CrmView data={data} onRefresh={setData} />}
              {ownerModule === 'sales' && <SalesOrdersView data={data} onRefresh={setData} />}
              {ownerModule === 'finance' && <FinancialView data={data} onRefresh={setData} />}
              {ownerModule === 'procurement' && <ProcurementView data={data} onRefresh={setData} />}
              {ownerModule === 'warehouse' && <WarehouseDistributionView data={data} onRefresh={setData} />}
              {ownerModule === 'hr' && <HrManagementView data={data} onRefresh={setData} />}
              {ownerModule === 'attendance' && <AttendanceManagementView data={data} onRefresh={setData} />}
              {ownerModule === 'workflows' && <WorkflowAutomationView data={data} onRefresh={setData} />}
              {ownerModule === 'notifications' && <NotificationCentreView data={data} onRefresh={setData} />}
              {ownerModule === 'reports' && <ReportsDocumentsView data={data} onRefresh={setData} />}
              {ownerModule === 'settings' && <SettingsAdminView data={data} onRefresh={setData} />}
            </>
          ) : (
            <EmployeePortalViews
              data={data}
              activeEmployee={activeEmployee}
              activeTab={employeeTab}
              onSelectEmployee={setSelectedEmployeeId}
              onNavigate={setEmployeeTab}
              onRefresh={setData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
