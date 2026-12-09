import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Megaphone,
  Printer,
} from 'lucide-react';
import { apiRequest, formatInr, type BootstrapPayload } from '../../lib/api';
import type { Employee } from '../../types/erp';
import {
  Button,
  EmptyState,
  FieldLabel,
  InlineBanner,
  Input,
  KpiMetric,
  Panel,
  PanelHeader,
  RecordOriginText,
  Select,
  StatusText,
  Textarea,
} from '../ui/primitives';

interface EmployeePortalProps {
  data: BootstrapPayload;
  activeEmployee: Employee;
  activeTab: string;
  onSelectEmployee: (employeeId: string) => void;
  onNavigate: (tab: string) => void;
  onRefresh: (next: BootstrapPayload) => void;
}

export function EmployeePortalViews({
  data,
  activeEmployee,
  activeTab,
  onSelectEmployee,
  onNavigate,
  onRefresh,
}: EmployeePortalProps) {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Leave form state
  const [leaveType, setLeaveType] = useState<'Casual Leave' | 'Sick Leave' | 'Earned Leave'>('Casual Leave');
  const [startDate, setStartDate] = useState('2026-12-18');
  const [endDate, setEndDate] = useState('2026-12-19');
  const [leaveReason, setLeaveReason] = useState('');

  const myAttendance = useMemo(
    () => data.attendance.filter((a) => a.employeeId === activeEmployee.id),
    [data.attendance, activeEmployee.id]
  );
  const todayAttendance = myAttendance.find((a) => a.date === data.todayIso) ?? null;

  const myTasks = useMemo(
    () => data.tasks.filter((t) => t.assignedToId === activeEmployee.id),
    [data.tasks, activeEmployee.id]
  );

  const myLeaves = useMemo(
    () => data.leaveRequests.filter((l) => l.employeeId === activeEmployee.id),
    [data.leaveRequests, activeEmployee.id]
  );

  const myPayslips = useMemo(
    () => data.payslips.filter((p) => p.employeeId === activeEmployee.id),
    [data.payslips, activeEmployee.id]
  );

  const myAnnouncements = useMemo(
    () =>
      data.announcements.filter(
        (a) => a.department === 'All Departments' || a.department === activeEmployee.department
      ),
    [data.announcements, activeEmployee.department]
  );

  const myNotifications = useMemo(
    () =>
      data.notifications.filter(
        (n) =>
          (n.targetPortal === 'employee' || n.targetPortal === 'both') &&
          (!n.targetEmployeeId || n.targetEmployeeId === activeEmployee.id)
      ),
    [data.notifications, activeEmployee.id]
  );

  const handleCheckIn = async () => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/attendance/checkin', {
        method: 'POST',
        portal: 'Employee Portal',
        actor: activeEmployee.fullName,
        body: { employeeId: activeEmployee.id, notes: 'Checked in via Employee Portal' },
      });
      onRefresh(next);
      setSuccess(`Check-in recorded for ${activeEmployee.fullName} on ${data.todayIso}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/attendance/checkout', {
        method: 'POST',
        portal: 'Employee Portal',
        actor: activeEmployee.fullName,
        body: { employeeId: activeEmployee.id },
      });
      onRefresh(next);
      setSuccess(`Check-out recorded for ${activeEmployee.fullName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-out failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTask = async (taskId: string, progressPct: number, status: string) => {
    setError(null);
    try {
      const next = await apiRequest(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        portal: 'Employee Portal',
        actor: activeEmployee.fullName,
        body: { progressPct, status },
      });
      onRefresh(next);
      setSuccess('Task progress updated and synced to Owner Portal.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Task update failed.');
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/leaves', {
        method: 'POST',
        portal: 'Employee Portal',
        actor: activeEmployee.fullName,
        body: {
          employeeId: activeEmployee.id,
          leaveType,
          startDate,
          endDate,
          reason: leaveReason,
        },
      });
      onRefresh(next);
      setSuccess('Leave application submitted to HR & Owner approval queue.');
      setLeaveReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Leave submission failed.');
    } finally {
      setBusy(false);
    }
  };

  const employeePickerBar = (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white/74 backdrop-blur-xl border border-white/90 ring-1 ring-emerald-950/[0.06] rounded-xl shadow-[0_6px_20px_rgba(11,48,30,0.04)]">
      <div className="text-xs text-slate-600">
        <span className="font-semibold text-slate-900">Active Employee Profile:</span>{' '}
        <span className="font-medium text-emerald-800">
          {activeEmployee.fullName} ({activeEmployee.department})
        </span>
      </div>
      <Select
        aria-label="Switch demo employee profile"
        value={activeEmployee.id}
        onChange={(e) => onSelectEmployee(e.target.value)}
        className="w-72 bg-white/85"
      >
        {data.employees.map((e) => (
          <option key={e.id} value={e.id}>
            {e.fullName} — {e.roleTitle} ({e.department})
          </option>
        ))}
      </Select>
    </div>
  );

  // Compute grounded personal metrics
  const presentDays = myAttendance.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const totalLoggedDays = myAttendance.length;
  const attendancePct = totalLoggedDays > 0 ? Math.round((presentDays / totalLoggedDays) * 100) : null;
  const completedTasks = myTasks.filter((t) => t.status === 'Completed').length;

  return (
    <div className="space-y-6">
      {employeePickerBar}
      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      {/* 1. PERSONAL DASHBOARD */}
      {activeTab === 'emp-dashboard' && (
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-2xl glass-brand-hero px-6 py-6 text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-16 w-60 h-60 rounded-full border border-amber-200/15"
            />
            <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-amber-200/90">
                  {activeEmployee.department} · {activeEmployee.shift}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1">
                  Welcome, {activeEmployee.fullName}
                </h1>
                <p className="text-sm text-emerald-100/80 mt-1">
                  {activeEmployee.roleTitle} · Reporting to {activeEmployee.managerName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!todayAttendance?.checkIn ? (
                  <Button
                    onClick={handleCheckIn}
                    disabled={busy}
                    className="from-amber-400 via-amber-300 to-lime-300 hover:from-amber-300 hover:to-lime-200 text-emerald-950 font-semibold border-amber-200/80"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    Check In Now
                  </Button>
                ) : !todayAttendance.checkOut ? (
                  <Button
                    variant="outline"
                    onClick={handleCheckOut}
                    disabled={busy}
                    className="bg-white/14 hover:bg-white/24 text-white border-white/25 backdrop-blur-md"
                  >
                    <LogOut className="w-4 h-4 text-amber-200" aria-hidden="true" />
                    Check Out ({todayAttendance.checkIn} in)
                  </Button>
                ) : (
                  <span className="text-xs font-mono text-amber-200 font-medium">
                    Shift Complete ({todayAttendance.hoursWorked}h)
                  </span>
                )}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiMetric
              label="Today's Attendance"
              value={todayAttendance?.checkIn ? todayAttendance.status : 'Not Checked In'}
              tone={todayAttendance?.checkIn ? 'positive' : 'warning'}
              note={todayAttendance?.checkIn ? `Check-in: ${todayAttendance.checkIn}` : `Date: ${data.todayIso}`}
            />
            <KpiMetric
              label="Assigned Tasks"
              value={String(myTasks.length)}
              note={`${completedTasks} completed · ${myTasks.length - completedTasks} active`}
            />
            <KpiMetric
              label="Attendance Rate (Logged Cycle)"
              value={attendancePct !== null ? `${attendancePct}%` : 'Unavailable'}
              note={`${presentDays} of ${totalLoggedDays} recorded workdays`}
            />
            <KpiMetric
              label="Latest Demo Net Pay"
              value={myPayslips[0] ? formatInr(myPayslips[0].netPay) : 'Unavailable'}
              note={myPayslips[0] ? `${myPayslips[0].monthLabel} · Demo Record` : 'No slips found'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Panel className="lg:col-span-7">
              <PanelHeader
                title="My Assigned Tasks & Deadlines"
                subtitle="Update progress directly to notify your supervisor"
                action={
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('emp-tasks')}>
                    View All Tasks
                  </Button>
                }
              />
              <div className="divide-y divide-slate-100">
                {myTasks.length === 0 ? (
                  <EmptyState title="No tasks assigned" description="You have no open tasks assigned right now." />
                ) : (
                  myTasks.map((t) => (
                    <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900">{t.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Due {t.dueDate} · {t.priority.toUpperCase()} · {t.progressPct}% complete
                        </div>
                      </div>
                      {t.status !== 'Completed' ? (
                        <Button variant="outline" size="sm" onClick={() => handleUpdateTask(t.id, 100, 'Completed')}>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Mark Complete
                        </Button>
                      ) : (
                        <StatusText label="Completed" tone="success" />
                      )}
                    </div>
                  ))
                )}
              </div>
            </Panel>

            <Panel className="lg:col-span-5">
              <PanelHeader
                title="Company Announcements"
                subtitle="Latest notices from NUTRIVA Foods Pune HQ"
                action={
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('emp-announcements')}>
                    All Notices
                  </Button>
                }
              />
              <div className="divide-y divide-slate-100">
                {myAnnouncements.slice(0, 4).map((a) => (
                  <div key={a.id} className="p-4 space-y-1">
                    <div className="text-xs text-slate-500">
                      {a.publishedDate} · {a.department}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{a.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{a.body}</p>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* 2. ATTENDANCE & CHECK-IN/CHECK-OUT */}
      {activeTab === 'emp-attendance' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Attendance & Check-In / Check-Out</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Live shift punch-in synced immediately with HR Attendance Management and rule-based alerts.
            </p>
          </div>

          <Panel className="p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1">
                <div className="text-xs font-mono text-slate-500">DATE: {data.todayIso} · SHIFT: {activeEmployee.shift}</div>
                <h2 className="text-xl font-bold text-slate-900">
                  {todayAttendance?.checkOut
                    ? 'Today’s Shift Completed'
                    : todayAttendance?.checkIn
                      ? `Checked In at ${todayAttendance.checkIn}`
                      : 'Not Yet Checked In Today'}
                </h2>
                <p className="text-sm text-slate-600">
                  {todayAttendance?.notes || 'Record your shift arrival and departure to keep your attendance sheet accurate.'}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Button onClick={handleCheckIn} disabled={busy || Boolean(todayAttendance?.checkIn)}>
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  Check In
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleCheckOut}
                  disabled={busy || !todayAttendance?.checkIn || Boolean(todayAttendance?.checkOut)}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Check Out
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* 3. ATTENDANCE HISTORY */}
      {activeTab === 'emp-history' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Attendance History</h1>
            <p className="text-sm text-slate-600 mt-0.5">Recorded check-ins, check-outs, hours worked, and shift notes.</p>
          </div>
          <Panel>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Check-In</th>
                    <th className="py-2.5 px-4 font-medium">Check-Out</th>
                    <th className="py-2.5 px-4 font-medium text-right">Hours Worked</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Notes</th>
                    <th className="py-2.5 px-4 font-medium">Origin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myAttendance.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-900">{a.date}</td>
                      <td className="py-2.5 px-4 font-mono text-xs">{a.checkIn ?? '—'}</td>
                      <td className="py-2.5 px-4 font-mono text-xs">{a.checkOut ?? '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{a.hoursWorked}h</td>
                      <td className="py-2.5 px-4">
                        <StatusText label={a.status} tone={a.status === 'Present' ? 'success' : a.status === 'Late' ? 'warning' : 'neutral'} />
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{a.notes || '—'}</td>
                      <td className="py-2.5 px-4">
                        <RecordOriginText isDemo={a.isDemo} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* 4. ASSIGNED TASKS & DEADLINES */}
      {activeTab === 'emp-tasks' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Assigned Tasks & Deadlines</h1>
            <p className="text-sm text-slate-600 mt-0.5">Update task milestones; completed tasks automatically clear overdue task alerts.</p>
          </div>
          <Panel>
            {myTasks.length === 0 ? (
              <EmptyState title="No tasks assigned" description="Check back later for shift assignments from your department lead." />
            ) : (
              <div className="divide-y divide-slate-100">
                {myTasks.map((t) => (
                  <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-slate-500">
                        {t.department} · Due <span className="font-mono">{t.dueDate}</span> · Priority {t.priority.toUpperCase()}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{t.title}</h3>
                      <p className="text-xs text-slate-600">{t.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusText
                        label={`${t.status} (${t.progressPct}%)`}
                        tone={t.status === 'Completed' ? 'success' : t.status === 'Overdue' ? 'danger' : 'warning'}
                      />
                      {t.status !== 'Completed' && (
                        <>
                          <Button variant="outline" size="sm" onClick={() => handleUpdateTask(t.id, 75, 'In Progress')}>
                            75% Progress
                          </Button>
                          <Button size="sm" onClick={() => handleUpdateTask(t.id, 100, 'Completed')}>
                            Complete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* 5. LEAVE APPLICATIONS */}
      {activeTab === 'emp-leaves' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Leave Applications</h1>
            <p className="text-sm text-slate-600 mt-0.5">Submit leave requests directly to the Owner / HR approval queue.</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Panel className="lg:col-span-5">
              <PanelHeader title="Apply for Leave" subtitle="Triggers an HR approval notification immediately" />
              <form onSubmit={handleApplyLeave} className="p-5 space-y-4">
                <div>
                  <FieldLabel htmlFor="lv-type">Leave Type</FieldLabel>
                  <Select id="lv-type" value={leaveType} onChange={(e) => setLeaveType(e.target.value as typeof leaveType)}>
                    <option value="Casual Leave">Casual Leave</option>
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Earned Leave">Earned Leave</option>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="lv-start">Start Date</FieldLabel>
                    <Input id="lv-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                  </div>
                  <div>
                    <FieldLabel htmlFor="lv-end">End Date</FieldLabel>
                    <Input id="lv-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
                  </div>
                </div>
                <div>
                  <FieldLabel htmlFor="lv-reason">Reason</FieldLabel>
                  <Textarea id="lv-reason" rows={3} value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} required placeholder="Brief reason for leave..." />
                </div>
                <Button type="submit" disabled={busy} className="w-full">
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                  Submit Leave Application
                </Button>
              </form>
            </Panel>

            <Panel className="lg:col-span-7">
              <PanelHeader title="My Leave History" subtitle="Live approval statuses" />
              {myLeaves.length === 0 ? (
                <EmptyState title="No leave requests yet" description="Submit a request on the left to track its status here." />
              ) : (
                <div className="divide-y divide-slate-100">
                  {myLeaves.map((l) => (
                    <div key={l.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {l.leaveType} ({l.days} day{l.days > 1 ? 's' : ''})
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5">
                          {l.startDate} to {l.endDate} · Applied {l.appliedAt}
                        </div>
                        <div className="text-xs text-slate-600 mt-1">{l.reason}</div>
                      </div>
                      <div className="text-right">
                        <StatusText
                          label={l.status}
                          tone={l.status === 'Approved' ? 'success' : l.status === 'Rejected' ? 'danger' : 'warning'}
                        />
                        <div className="mt-1">
                          <RecordOriginText isDemo={l.isDemo} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      {/* 6. SALARY & PAYSLIP DEMO RECORDS */}
      {activeTab === 'emp-payslips' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Salary & Payslip Demo Records</h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Clearly labeled demonstration payroll records — no real confidential employee payroll data exposed.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print Payslip
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {myPayslips.map((p) => (
              <Panel key={p.id}>
                <PanelHeader
                  title={`${p.monthLabel} — Demo Payslip`}
                  subtitle={`${activeEmployee.fullName} (${activeEmployee.employeeCode}) · ${activeEmployee.department}`}
                  action={<StatusText label="DEMO RECORD" tone="info" />}
                />
                <div className="p-5 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Basic Pay</span>
                    <span className="font-mono tabular-nums">{formatInr(p.basicPay)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">House Rent Allowance (HRA)</span>
                    <span className="font-mono tabular-nums">{formatInr(p.hra)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Shift & Production Allowances</span>
                    <span className="font-mono tabular-nums">{formatInr(p.allowances)}</span>
                  </div>
                  <div className="flex justify-between text-red-700 pt-2 border-t border-slate-100">
                    <span>Provident Fund (EPF 12%)</span>
                    <span className="font-mono tabular-nums">−{formatInr(p.pfDeduction)}</span>
                  </div>
                  <div className="flex justify-between text-red-700">
                    <span>Professional Tax / TDS</span>
                    <span className="font-mono tabular-nums">−{formatInr(p.taxDeduction)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 pt-3 border-t border-slate-200 text-base">
                    <span>Net Payable (Demo)</span>
                    <span className="font-mono tabular-nums text-emerald-700">{formatInr(p.netPay)}</span>
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        </div>
      )}

      {/* 7. PERFORMANCE OVERVIEW */}
      {activeTab === 'emp-performance' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Performance Overview</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Grounded strictly in recorded attendance and task completion data. Unavailable appraisal fields are clearly disclosed.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiMetric
              label="Attendance Consistency"
              value={attendancePct !== null ? `${attendancePct}%` : 'Unavailable'}
              tone="positive"
              note={`Calculated from ${totalLoggedDays} logged shifts`}
            />
            <KpiMetric
              label="Task Completion Ratio"
              value={myTasks.length > 0 ? `${Math.round((completedTasks / myTasks.length) * 100)}%` : 'No tasks logged'}
              note={`${completedTasks} of ${myTasks.length} assigned tasks completed`}
            />
            <KpiMetric
              label="Annual Appraisal Rating"
              value="Unavailable"
              note="Annual appraisal cycle opens March 2027 (not fabricated)"
            />
          </div>
        </div>
      )}

      {/* 8. ANNOUNCEMENTS */}
      {activeTab === 'emp-announcements' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Announcements</h1>
            <p className="text-sm text-slate-600 mt-0.5">Plant-wide and {activeEmployee.department} circulars from NUTRIVA Foods HQ.</p>
          </div>
          <div className="space-y-3">
            {myAnnouncements.map((a) => (
              <Panel key={a.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <Megaphone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>{a.department}</span>
                    <span aria-hidden="true">·</span>
                    <span>By {a.author}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{a.publishedDate}</span>
                  </div>
                  <StatusText label={a.priority} tone={a.priority === 'Important' ? 'warning' : 'neutral'} />
                </div>
                <h2 className="text-base font-semibold text-slate-900">{a.title}</h2>
                <p className="text-sm text-slate-700 leading-relaxed">{a.body}</p>
              </Panel>
            ))}
          </div>
        </div>
      )}

      {/* 9. EMPLOYEE NOTIFICATIONS */}
      {activeTab === 'emp-notifications' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My Notifications</h1>
            <p className="text-sm text-slate-600 mt-0.5">Task deadlines, attendance reminders, and shift updates relevant to your profile.</p>
          </div>
          <Panel>
            {myNotifications.length === 0 ? (
              <EmptyState
                title="You are all caught up"
                description="No active overdue tasks or missing check-in warnings for your profile."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {myNotifications.map((n) => (
                  <div key={n.id} className="p-5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Bell className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                      <span>{n.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{n.date}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                    <p className="text-xs text-slate-600">{n.description}</p>
                    <p className="text-xs text-emerald-800">Action: {n.recommendedAction}</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* 10. PROFILE & SETTINGS */}
      {activeTab === 'emp-profile' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Profile & Settings</h1>
            <p className="text-sm text-slate-600 mt-0.5">Employee master profile and plant contact records.</p>
          </div>
          <Panel>
            <PanelHeader
              title={activeEmployee.fullName}
              subtitle={`${activeEmployee.employeeCode} · ${activeEmployee.roleTitle}`}
              action={<RecordOriginText isDemo={activeEmployee.isDemo} />}
            />
            <dl className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Department</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{activeEmployee.department}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Assigned Shift</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{activeEmployee.shift}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Work Email</dt>
                <dd className="font-mono text-xs text-slate-800 mt-0.5">{activeEmployee.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Phone</dt>
                <dd className="font-mono text-xs text-slate-800 mt-0.5">{activeEmployee.phone}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Reporting Manager</dt>
                <dd className="font-medium text-slate-900 mt-0.5">{activeEmployee.managerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Emergency Contact</dt>
                <dd className="font-mono text-xs text-slate-800 mt-0.5">{activeEmployee.emergencyContact}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      )}
    </div>
  );
}
