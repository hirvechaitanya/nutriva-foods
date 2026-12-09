import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Download,
  FileText,
  ImageIcon,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, exportRowsToCsv, formatInr, type BootstrapPayload } from '../../lib/api';
import { DEPARTMENTS, type Department, type NotificationThresholds } from '../../types/erp';
import {
  Button,
  EmptyState,
  FieldLabel,
  InlineBanner,
  Input,
  KpiMetric,
  Modal,
  Panel,
  PanelHeader,
  RecordOriginText,
  Select,
  StatusText,
  Textarea,
} from '../ui/primitives';

interface SharedProps {
  data: BootstrapPayload;
  onRefresh: (next: BootstrapPayload) => void;
}

// ==========================================
// 1. EMPLOYEE & HR MANAGEMENT
// ==========================================

export function HrManagementView({ data, onRefresh }: SharedProps) {
  const [deptFilter, setDeptFilter] = useState<'All' | Department>('All');
  const [search, setSearch] = useState('');
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Employee form
  const [fullName, setFullName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState<Department>('Production');
  const [email, setEmail] = useState('');
  const [monthlySalary, setMonthlySalary] = useState('38000');

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [assignedToId, setAssignedToId] = useState(data.employees[1]?.id ?? '');
  const [taskDue, setTaskDue] = useState('2026-12-13');
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('high');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annDept, setAnnDept] = useState<'All Departments' | Department>('All Departments');

  const filteredEmployees = data.employees.filter((e) => {
    if (deptFilter !== 'All' && e.department !== deptFilter) return false;
    if (search && !`${e.fullName} ${e.roleTitle} ${e.employeeCode} ${e.department}`.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const next = await apiRequest('/api/employees', {
        method: 'POST',
        body: { fullName, roleTitle, department, email, monthlySalary: Number(monthlySalary) },
      });
      onRefresh(next);
      setSuccess(`Added employee ${fullName} to ${department}.`);
      setShowEmpModal(false);
      setFullName('');
      setRoleTitle('');
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add employee.');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const emp = data.employees.find((x) => x.id === assignedToId);
      const next = await apiRequest('/api/tasks', {
        method: 'POST',
        body: {
          title: taskTitle,
          description: taskDesc,
          assignedToId,
          department: emp?.department ?? 'Production',
          dueDate: taskDue,
          priority: taskPriority,
        },
      });
      onRefresh(next);
      setSuccess(`Assigned task "${taskTitle}" to ${emp?.fullName ?? 'employee'}.`);
      setShowTaskModal(false);
      setTaskTitle('');
      setTaskDesc('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign task.');
    }
  };

  const handleLeaveDecision = async (id: string, status: 'Approved' | 'Rejected') => {
    setError(null);
    try {
      const next = await apiRequest(`/api/leaves/${id}`, { method: 'PATCH', body: { status } });
      onRefresh(next);
      setSuccess(`Leave request marked ${status}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update leave.');
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const next = await apiRequest('/api/announcements', {
        method: 'POST',
        body: { title: annTitle, body: annBody, department: annDept, priority: 'Important' },
      });
      onRefresh(next);
      setSuccess(`Published announcement "${annTitle}" to Employee Portal.`);
      setShowAnnModal(false);
      setAnnTitle('');
      setAnnBody('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Employee & HR Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Workforce directory across all 7 NUTRIVA Foods departments, leave approvals, task assignment, and company announcements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowAnnModal(true)}>
            Post Announcement
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowTaskModal(true)}>
            Assign Task
          </Button>
          <Button size="sm" onClick={() => setShowEmpModal(true)}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Employee
          </Button>
        </div>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Total Staff" value={String(data.employees.length)} note="Across 7 Pune plant departments" />
        <KpiMetric label="Active Employees" value={String(data.employees.filter((e) => e.status === 'Active').length)} tone="positive" note="On active shift roster" />
        <KpiMetric
          label="Pending Leave Requests"
          value={String(data.leaveRequests.filter((l) => l.status === 'Pending').length)}
          tone="warning"
          note="Awaiting HR / Owner decision"
        />
        <KpiMetric
          label="Monthly Payroll Run-Rate"
          value={formatInr(data.employees.reduce((s, e) => s + e.monthlySalary, 0))}
          note="Demo salary structures"
        />
      </div>

      <Panel>
        <PanelHeader
          title="Employee Directory"
          subtitle="Filter by any of the 7 core departments"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                <Input
                  aria-label="Search employees"
                  placeholder="Search name, role, code..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 w-52"
                />
              </div>
              <Select
                aria-label="Filter employees by department"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value as typeof deptFilter)}
                className="w-52"
              >
                <option value="All">All 7 Departments</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium">Department · Role</th>
                <th className="py-2.5 px-4 font-medium">Shift</th>
                <th className="py-2.5 px-4 font-medium text-right">Monthly Salary</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Origin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{e.fullName}</div>
                    <div className="text-xs font-mono text-slate-400">
                      {e.employeeCode} · {e.email}
                    </div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="text-slate-900 text-xs font-medium">{e.department}</div>
                    <div className="text-xs text-slate-500">{e.roleTitle}</div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{e.shift}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatInr(e.monthlySalary)}</td>
                  <td className="py-2.5 px-4">
                    <StatusText label={e.status} tone={e.status === 'Active' ? 'success' : 'warning'} />
                  </td>
                  <td className="py-2.5 px-4">
                    <RecordOriginText isDemo={e.isDemo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Leave Requests Approval Queue */}
      <Panel>
        <PanelHeader title="Leave Applications Queue" subtitle="Approvals immediately sync with the Employee Portal and Notification Centre" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium">Type · Dates</th>
                <th className="py-2.5 px-4 font-medium">Reason</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.leaveRequests.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{l.employeeName}</div>
                    <div className="text-xs text-slate-500">{l.department}</div>
                  </td>
                  <td className="py-2.5 px-4 text-xs">
                    <div className="font-medium text-slate-800">
                      {l.leaveType} ({l.days}d)
                    </div>
                    <div className="font-mono text-slate-500">
                      {l.startDate} → {l.endDate}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{l.reason}</td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      label={l.status}
                      tone={l.status === 'Approved' ? 'success' : l.status === 'Rejected' ? 'danger' : 'warning'}
                    />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {l.status === 'Pending' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="primary" onClick={() => handleLeaveDecision(l.id, 'Approved')}>
                          Approve
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleLeaveDecision(l.id, 'Rejected')}>
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Decided</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal open={showEmpModal} title="Add New Employee" onClose={() => setShowEmpModal(false)}>
        <form onSubmit={handleAddEmployee} className="space-y-4">
          <div>
            <FieldLabel htmlFor="emp-name">Full Name</FieldLabel>
            <Input id="emp-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="emp-dept">Department</FieldLabel>
              <Select id="emp-dept" value={department} onChange={(e) => setDepartment(e.target.value as Department)}>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="emp-role">Role Title</FieldLabel>
              <Input id="emp-role" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="emp-email">Work Email</FieldLabel>
              <Input id="emp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="emp-sal">Monthly Salary (₹)</FieldLabel>
              <Input id="emp-sal" type="number" min={10000} value={monthlySalary} onChange={(e) => setMonthlySalary(e.target.value)} required />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowEmpModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Employee</Button>
          </div>
        </form>
      </Modal>

      <Modal open={showTaskModal} title="Assign Employee Task" onClose={() => setShowTaskModal(false)}>
        <form onSubmit={handleAddTask} className="space-y-4">
          <div>
            <FieldLabel htmlFor="t-title">Task Title</FieldLabel>
            <Input id="t-title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
          </div>
          <div>
            <FieldLabel htmlFor="t-emp">Assign To</FieldLabel>
            <Select id="t-emp" value={assignedToId} onChange={(e) => setAssignedToId(e.target.value)}>
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.department})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="t-due">Due Date</FieldLabel>
              <Input id="t-due" type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="t-pri">Priority</FieldLabel>
              <Select id="t-pri" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="t-desc">Instructions</FieldLabel>
            <Textarea id="t-desc" rows={2} value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowTaskModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Assign Task</Button>
          </div>
        </form>
      </Modal>

      <Modal open={showAnnModal} title="Publish Company Announcement" onClose={() => setShowAnnModal(false)}>
        <form onSubmit={handlePostAnnouncement} className="space-y-4">
          <div>
            <FieldLabel htmlFor="ann-title">Headline</FieldLabel>
            <Input id="ann-title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} required />
          </div>
          <div>
            <FieldLabel htmlFor="ann-dept">Target Audience</FieldLabel>
            <Select id="ann-dept" value={annDept} onChange={(e) => setAnnDept(e.target.value as typeof annDept)}>
              <option value="All Departments">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="ann-body">Message</FieldLabel>
            <Textarea id="ann-body" rows={3} value={annBody} onChange={(e) => setAnnBody(e.target.value)} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowAnnModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish Notice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 2. ATTENDANCE MANAGEMENT (OWNER VIEW)
// ==========================================

export function AttendanceManagementView({ data, onRefresh }: SharedProps) {
  const [dateFilter, setDateFilter] = useState(data.todayIso);
  const [deptFilter, setDeptFilter] = useState<'All' | Department>('All');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const uniqueDates = useMemo(() => {
    const set = new Set(data.attendance.map((a) => a.date));
    set.add(data.todayIso);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data.attendance, data.todayIso]);

  const rowsForDate = useMemo(() => {
    const byEmp = new Map(data.attendance.filter((a) => a.date === dateFilter).map((a) => [a.employeeId, a]));
    return data.employees
      .filter((e) => deptFilter === 'All' || e.department === deptFilter)
      .map((e) => ({
        employee: e,
        record: byEmp.get(e.id) ?? null,
      }));
  }, [data.attendance, data.employees, dateFilter, deptFilter]);

  const quickCheckIn = async (employeeId: string, fullName: string) => {
    setError(null);
    try {
      const next = await apiRequest('/api/attendance/checkin', {
        method: 'POST',
        body: { employeeId, notes: 'Marked by HR / Owner' },
      });
      onRefresh(next);
      setSuccess(`Recorded check-in for ${fullName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark check-in.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Attendance Management</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Daily plant attendance roster, late arrival pattern detection, and missing check-in monitoring.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Filter attendance by date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-40">
            {uniqueDates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
          <Select aria-label="Filter attendance by department" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value as typeof deptFilter)} className="w-52">
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <Panel>
        <PanelHeader title={`Shift Attendance Register — ${dateFilter}`} subtitle="Missing check-ins automatically trigger HR alerts" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium">Department · Shift</th>
                <th className="py-2.5 px-4 font-medium">Check-In</th>
                <th className="py-2.5 px-4 font-medium">Check-Out</th>
                <th className="py-2.5 px-4 font-medium text-right">Hours</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowsForDate.map(({ employee, record }) => (
                <tr key={employee.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{employee.fullName}</div>
                    <div className="text-xs font-mono text-slate-400">{employee.employeeCode}</div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    <div className="font-medium text-slate-800">{employee.department}</div>
                    <div>{employee.shift}</div>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-800">{record?.checkIn ?? '—'}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-800">{record?.checkOut ?? '—'}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {record ? `${record.hoursWorked}h` : '0h'}
                  </td>
                  <td className="py-2.5 px-4">
                    {record ? (
                      <StatusText
                        label={record.status}
                        tone={record.status === 'Present' ? 'success' : record.status === 'Late' ? 'warning' : 'neutral'}
                      />
                    ) : (
                      <StatusText label="Missing Check-In" tone="danger" />
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {!record && dateFilter === data.todayIso ? (
                      <Button variant="outline" size="sm" onClick={() => quickCheckIn(employee.id, employee.fullName)}>
                        Log Check-In
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">{record?.notes || 'Recorded'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ==========================================
// 3. WORKFLOW AUTOMATION
// ==========================================

export function WorkflowAutomationView({ data, onRefresh }: SharedProps) {
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const toggleRule = async (id: string) => {
    const next = await apiRequest(`/api/workflows/${id}/toggle`, { method: 'PATCH' });
    onRefresh(next);
  };

  const runAll = async () => {
    setBusy(true);
    try {
      const next = await apiRequest('/api/workflows/run', { method: 'POST' });
      onRefresh(next);
      setSuccess('Executed all enabled deterministic business rules and synchronized the Notification Centre.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Workflow Automation</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Minimum manual work → Maximum automation. Deterministic rule pipelines operating independently of AI.
          </p>
        </div>
        <Button size="sm" onClick={runAll} disabled={busy}>
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          Run Automation Engine Now
        </Button>
      </div>

      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <Panel>
        <PanelHeader title="Active Business Automation Rules" subtitle="Toggle rules on/off or execute on demand" />
        <div className="divide-y divide-slate-100">
          {data.workflowRules.map((rule) => (
            <div key={rule.id} className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70">
              <div className="min-w-0 max-w-2xl">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{rule.department}</span>
                  <span aria-hidden="true">·</span>
                  <span>{rule.triggerType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{rule.executionsCount} runs</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">{rule.name}</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  <strong className="text-slate-800">When:</strong> {rule.conditionSummary} →{' '}
                  <strong className="text-slate-800">Action:</strong> {rule.automatedAction}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusText label={rule.enabled ? 'Enabled' : 'Paused'} tone={rule.enabled ? 'success' : 'neutral'} />
                <Button variant="outline" size="sm" onClick={() => toggleRule(rule.id)}>
                  {rule.enabled ? 'Pause Rule' : 'Enable Rule'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ==========================================
// 4. NOTIFICATION & WARNING CENTRE
// ==========================================

export function NotificationCentreView({ data, onRefresh }: SharedProps) {
  const [statusFilter, setStatusFilter] = useState<'active' | 'unread' | 'dismissed' | 'resolved' | 'all'>('active');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholds, setThresholds] = useState<NotificationThresholds>(data.settings.thresholds);
  const [success, setSuccess] = useState<string | null>(null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(data.notifications.map((n) => n.category))).sort()],
    [data.notifications]
  );

  const filtered = useMemo(() => {
    return data.notifications.filter((n) => {
      if (statusFilter === 'active' && (n.status === 'dismissed' || n.status === 'resolved')) return false;
      if (statusFilter !== 'active' && statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && n.priority !== priorityFilter) return false;
      if (categoryFilter !== 'All' && n.category !== categoryFilter) return false;
      return true;
    });
  }, [data.notifications, statusFilter, priorityFilter, categoryFilter]);

  const updateStatus = async (id: string, status: 'read' | 'unread' | 'dismissed') => {
    const next = await apiRequest(`/api/notifications/${id}`, { method: 'PATCH', body: { status } });
    onRefresh(next);
  };

  const saveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = await apiRequest('/api/settings/thresholds', { method: 'PATCH', body: thresholds });
    onRefresh(next);
    setSuccess('Saved configurable rule thresholds and re-evaluated active alerts.');
    setShowThresholds(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Notification & Warning Centre</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Rule-based alerting across inventory, FEFO expiry, QC wastage, HR attendance, delays, payments, and budgets. No duplicate unresolved alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowThresholds(true)}>
            Configure Thresholds
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              const next = await apiRequest('/api/workflows/run', { method: 'POST' });
              onRefresh(next);
              setSuccess('Re-scanned database against all notification rules.');
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Re-Scan Rules
          </Button>
        </div>
      </div>

      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(
            [
              { id: 'active', label: 'Active' },
              { id: 'unread', label: 'Unread' },
              { id: 'dismissed', label: 'Dismissed' },
              { id: 'resolved', label: 'Resolved History' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Filter notifications by category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select aria-label="Filter notifications by priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)} className="w-36">
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
          </Select>
        </div>
      </div>

      <Panel>
        <PanelHeader title={`Alerts (${filtered.length})`} subtitle="Each alert includes related record, date, priority, and recommended action" />
        {filtered.length === 0 ? (
          <EmptyState
            title="No notifications match this filter"
            description="All business rules are either nominal or filtered out by your current view."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((n) => (
              <div key={n.id} className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${n.status === 'unread' ? 'bg-white' : 'bg-slate-50/50'}`}>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <StatusText
                      label={n.priority.toUpperCase()}
                      tone={n.priority === 'critical' ? 'danger' : n.priority === 'high' ? 'warning' : 'neutral'}
                    />
                    <span aria-hidden="true">·</span>
                    <span>{n.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{n.relatedRecordLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{n.date}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{n.status}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.description}</p>
                  <p className="text-xs text-emerald-800">
                    <span className="font-medium">Recommended Action:</span> {n.recommendedAction}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {n.status === 'unread' ? (
                    <Button variant="outline" size="sm" onClick={() => updateStatus(n.id, 'read')}>
                      <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Mark Read
                    </Button>
                  ) : n.status === 'read' ? (
                    <Button variant="ghost" size="sm" onClick={() => updateStatus(n.id, 'unread')}>
                      Unread
                    </Button>
                  ) : null}
                  {n.status !== 'dismissed' && n.status !== 'resolved' && (
                    <Button variant="ghost" size="sm" onClick={() => updateStatus(n.id, 'dismissed')} aria-label={`Dismiss ${n.title}`}>
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      Dismiss
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Modal open={showThresholds} title="Configure Notification Thresholds" onClose={() => setShowThresholds(false)}>
        <form onSubmit={saveThresholds} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="th-exp">Expiry Warning Window (Days)</FieldLabel>
              <Input
                id="th-exp"
                type="number"
                min={1}
                value={thresholds.expiryWarningDays}
                onChange={(e) => setThresholds({ ...thresholds, expiryWarningDays: Number(e.target.value) })}
              />
            </div>
            <div>
              <FieldLabel htmlFor="th-unsold">Old Unsold SKU Threshold (Days)</FieldLabel>
              <Input
                id="th-unsold"
                type="number"
                min={7}
                value={thresholds.unsoldAgeDays}
                onChange={(e) => setThresholds({ ...thresholds, unsoldAgeDays: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="th-waste">Max Wastage Ceiling (%)</FieldLabel>
              <Input
                id="th-waste"
                type="number"
                step="0.5"
                value={thresholds.wastageThresholdPct}
                onChange={(e) => setThresholds({ ...thresholds, wastageThresholdPct: Number(e.target.value) })}
              />
            </div>
            <div>
              <FieldLabel htmlFor="th-expmult">Unusual Expense Multiplier (× Avg)</FieldLabel>
              <Input
                id="th-expmult"
                type="number"
                step="0.1"
                value={thresholds.unusualExpenseMultiplier}
                onChange={(e) => setThresholds({ ...thresholds, unusualExpenseMultiplier: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowThresholds(false)}>
              Cancel
            </Button>
            <Button type="submit">Save & Re-Evaluate</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 5. REPORTS & DOCUMENTS
// ==========================================

export function ReportsDocumentsView({ data }: SharedProps) {
  const reports = [
    {
      title: 'Inventory Valuation Report (Strictly at Cost)',
      description: 'Raw materials and 44 finished SKUs valued at recorded acquisition/manufacturing cost (never selling price).',
      onExport: () =>
        exportRowsToCsv(
          'nutriva-inventory-valuation-at-cost.csv',
          ['Type', 'Code', 'Name', 'Stock', 'Unit Cost (INR)', 'Value At Cost (INR)'],
          [
            ...data.rawMaterials.map((r) => ['Raw Material', r.code, r.name, r.currentStock, r.unitCost, r.currentStock * r.unitCost]),
            ...data.skus.map((s) => ['Finished SKU', s.skuCode, `${s.productName} ${s.packSizeLabel}`, s.currentStock, s.manufacturingCost, s.currentStock * s.manufacturingCost]),
          ]
        ),
    },
    {
      title: 'Sales & Cash Collection Register (GST Ready)',
      description: 'Separates invoiced revenue, recorded COGS, cash received, and open customer receivables.',
      onExport: () =>
        exportRowsToCsv(
          'nutriva-sales-register.csv',
          ['Order No', 'Date', 'Customer', 'Status', 'Invoiced Revenue', 'COGS', 'Cash Received', 'Payment Status', 'Record Origin'],
          data.salesOrders.map((o) => [o.orderNumber, o.orderDate, o.customerName, o.status, o.totalRevenue, o.totalCogs, o.cashReceived, o.paymentStatus, o.isDemo ? 'Demo' : 'Live'])
        ),
    },
    {
      title: 'FSSAI Batch Traceability & FEFO Expiry Sheet',
      description: 'Complete batch register with manufacture date, expiry date, QC approval status, and available quantity.',
      onExport: () =>
        exportRowsToCsv(
          'nutriva-fefo-batches.csv',
          ['Batch Code', 'SKU', 'Product', 'Mfg Date', 'Expiry Date', 'Available Qty', 'QC Status', 'Zone'],
          data.batches.map((b) => [b.batchCode, b.skuCode, b.productName, b.manufactureDate, b.expiryDate, b.availableQty, b.qcStatus, b.warehouseZone])
        ),
    },
    {
      title: 'HR Attendance & Department Roster',
      description: 'Logged check-ins, check-outs, hours worked, and attendance statuses across all 7 departments.',
      onExport: () =>
        exportRowsToCsv(
          'nutriva-attendance.csv',
          ['Date', 'Employee', 'Department', 'Check-In', 'Check-Out', 'Hours', 'Status'],
          data.attendance.map((a) => [a.date, a.employeeName, a.department, a.checkIn, a.checkOut, a.hoursWorked, a.status])
        ),
    },
    {
      title: 'Immutable Audit Trail Log',
      description: 'Timestamped change history of all inventory, sales, production, HR, and configuration mutations.',
      onExport: () =>
        exportRowsToCsv(
          'nutriva-audit-log.csv',
          ['Timestamp', 'Actor', 'Portal', 'Action', 'Entity', 'Details'],
          data.auditLogs.map((l) => [l.timestamp, l.actor, l.portal, l.action, `${l.entityType}:${l.entityId}`, l.details])
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Reports & Documents</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Download verified CSV exports or print compliance summaries directly from the live database.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          Print Summary
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reports.map((rep) => (
          <Panel key={rep.title} className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{rep.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{rep.description}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={rep.onExport}>
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download CSV
              </Button>
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// 6. SETTINGS, OFFICIAL LOGO UPLOAD & AUDIT LOG
// ==========================================

export function SettingsAdminView({ data, onRefresh }: SharedProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setBusy(true);
        const dataUrl = String(reader.result);
        const next = await apiRequest('/api/brand/logo', {
          method: 'POST',
          body: { dataUrl },
        });
        onRefresh(next);
        setSuccess('Official NUTRIVA Foods logo uploaded and stored! Original packaging generation for all 20 finished products is now unlocked.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Logo upload failed.');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateAllPackaging = async () => {
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest<BootstrapPayload & { generatedCount?: number }>('/api/brand/packaging/generate', {
        method: 'POST',
        body: { forceRegenerate: true },
      });
      onRefresh(next);
      setSuccess(`Generated and saved ${next.generatedCount ?? 20} original packaging images embedding your exact uploaded logo.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Packaging generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/settings/reset-demo', { method: 'POST' });
      onRefresh(next);
      setSuccess('Reset demonstration database to initial clean Pune plant records.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const liveRecordCount =
    data.salesOrders.filter((o) => !o.isDemo).length +
    data.employees.filter((e) => !e.isDemo).length +
    data.workOrders.filter((w) => !w.isDemo).length +
    data.expenses.filter((x) => !x.isDemo).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Settings & Administration</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Company identity, official logo upload for the 20-product packaging studio, demo data governance, and immutable audit trail.
        </p>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      {/* Official Logo & Packaging Studio Unlock */}
      <Panel>
        <PanelHeader
          title="Official Company Logo & Packaging Image Studio"
          subtitle="Original packaging for all 20 finished products unlocks strictly after supplying the official NUTRIVA Foods logo"
        />
        <div className="p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-28 h-20 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center p-2 shrink-0">
              {data.settings.officialLogoUrl ? (
                <img
                  src={data.settings.officialLogoUrl}
                  alt="Official NUTRIVA Foods logo"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <div className="text-center">
                  <div className="text-sm font-extrabold tracking-tight text-slate-900">NUTRIVA</div>
                  <div className="text-[10px] text-slate-500">Temporary Text Logo</div>
                </div>
              )}
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {data.settings.officialLogoUrl ? 'Official Logo Verified & Active' : 'Using Clean Temporary Text-Based Logo'}
              </div>
              <p className="text-xs text-slate-600 mt-0.5 max-w-lg">
                Upload a PNG, JPG, WebP, or SVG official NUTRIVA Foods logo. Once supplied, the server embeds your exact logo into original, reusable packaging renders for the 20 finished products (never for raw materials).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{data.settings.officialLogoUrl ? 'Replace Logo' : 'Upload Official Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoUpload}
                className="sr-only"
                aria-label="Upload official NUTRIVA Foods logo"
              />
            </label>
            {data.settings.officialLogoUrl && (
              <Button size="md" onClick={handleGenerateAllPackaging} disabled={busy}>
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
                Generate All 20 Packaging Assets
              </Button>
            )}
          </div>
        </div>
      </Panel>

      {/* Company Profile & Auth Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel>
          <PanelHeader title="Company Identity & Plant Registration" subtitle="Registered manufacturing entity details" />
          <dl className="p-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Company</dt>
              <dd className="font-medium text-slate-900">{data.settings.companyName}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Tagline</dt>
              <dd className="font-medium text-slate-900">{data.settings.tagline}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Plant Address</dt>
              <dd className="text-slate-800 text-right">{data.settings.location}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-2">
              <dt className="text-slate-500">GSTIN</dt>
              <dd className="font-mono text-slate-800">{data.settings.gstin}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">FSSAI License</dt>
              <dd className="font-mono text-slate-800">{data.settings.fssaiLicense}</dd>
            </div>
          </dl>
        </Panel>

        <Panel>
          <PanelHeader title="Access Mode & Demo Data Governance" subtitle="Evaluation open access with production auth middleware boundary" />
          <div className="p-5 space-y-4 text-xs text-slate-600 leading-relaxed">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
              <p>
                <strong className="text-slate-900">Evaluation Open Access Active:</strong> Both Owner Portal and Employee Portal open directly with zero login barrier. All API routes carry a structured <code className="font-mono">req.authContext</code> boundary ready for production JWT/Firebase Auth without exposing real credentials.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
              <p>
                <strong className="text-slate-900">Demo vs. Live Record Separation:</strong> Seeded demonstration records are labeled <span className="font-mono text-slate-500">Demo</span> across every table, while records created during your evaluation are flagged <span className="font-mono text-emerald-700 font-medium">Live</span> ({liveRecordCount} live record(s) currently saved).
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-slate-500">Restore clean initial Pune demonstration records</span>
              <Button variant="outline" size="sm" onClick={handleResetDemo} disabled={busy}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset Demo Data
              </Button>
            </div>
          </div>
        </Panel>
      </div>

      {/* Audit Log */}
      <Panel>
        <PanelHeader title="Immutable System Audit Log" subtitle="Recent business mutations logged automatically by the server" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Timestamp</th>
                <th className="py-2.5 px-4 font-medium">Actor · Portal</th>
                <th className="py-2.5 px-4 font-medium">Action</th>
                <th className="py-2.5 px-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.slice(0, 20).map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {log.timestamp.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2 px-4 text-xs">
                    <span className="font-medium text-slate-800">{log.actor}</span>
                    <span className="text-slate-400 ml-1.5">· {log.portal}</span>
                  </td>
                  <td className="py-2 px-4 font-mono text-xs text-slate-700">{log.action}</td>
                  <td className="py-2 px-4 text-xs text-slate-600">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
