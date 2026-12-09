import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Factory, Plus } from 'lucide-react';
import { apiRequest, type BootstrapPayload } from '../../lib/api';
import {
  Button,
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
// MANUFACTURING & PRODUCTION (BOM + WORK ORDERS)
// ==========================================

export function ManufacturingView({ data, onRefresh }: SharedProps) {
  const [selectedBomProductId, setSelectedBomProductId] = useState(data.finishedProducts[0]?.id ?? 'prod-01');
  const [showModal, setShowModal] = useState(false);
  const [skuId, setSkuId] = useState(data.skus[0]?.id ?? '');
  const [plannedQty, setPlannedQty] = useState('600');
  const [scheduledEnd, setScheduledEnd] = useState('2026-12-12');
  const [supervisorName, setSupervisorName] = useState('Priya Kulkarni');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const bomForProduct = useMemo(
    () => data.bomItems.filter((b) => b.productId === selectedBomProductId),
    [data.bomItems, selectedBomProductId]
  );

  const handleCreateWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/work-orders', {
        method: 'POST',
        body: { skuId, plannedQty: Number(plannedQty), scheduledEnd, supervisorName },
      });
      onRefresh(next);
      setSuccess('Scheduled new production work order with automatic BOM material verification.');
      setShowModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create work order.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteWorkOrder = async (woId: string, planned: number) => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const produced = Math.round(planned * 0.98);
      const wastage = Math.max(1, planned - produced);
      const next = await apiRequest(`/api/work-orders/${woId}/complete`, {
        method: 'POST',
        body: { producedQty: produced, wastageQty: wastage },
      });
      onRefresh(next);
      setSuccess('Work order completed: BOM raw materials deducted atomically and new FEFO finished goods batch created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete work order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Manufacturing & Production</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Bill of Materials (BOM) recipes, production work orders, and atomic raw-material-to-batch stock conversion.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowModal(true)}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New Work Order
        </Button>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Total Work Orders" value={String(data.workOrders.length)} note="Active & completed plant runs" />
        <KpiMetric
          label="In Progress / WIP"
          value={String(data.workOrders.filter((w) => w.stage !== 'Completed' && w.stage !== 'Delayed').length)}
          note="Running across Pune production lines"
        />
        <KpiMetric
          label="Delayed / Blocked"
          value={String(data.workOrders.filter((w) => w.stage === 'Delayed').length)}
          tone="danger"
          note="Material shortage or schedule slip"
        />
        <KpiMetric
          label="Completed Runs"
          value={String(data.workOrders.filter((w) => w.stage === 'Completed').length)}
          tone="positive"
          note="Converted to FEFO batches"
        />
      </div>

      {/* Work Orders Table */}
      <Panel>
        <PanelHeader
          title="Production Schedule & Work Orders"
          subtitle="Completing a work order validates BOM availability, prevents negative raw stock, and mints a fresh FEFO batch"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Work Order</th>
                <th className="py-2.5 px-4 font-medium">SKU · Product</th>
                <th className="py-2.5 px-4 font-medium text-right">Planned</th>
                <th className="py-2.5 px-4 font-medium text-right">Produced</th>
                <th className="py-2.5 px-4 font-medium text-right">Wastage</th>
                <th className="py-2.5 px-4 font-medium">Stage</th>
                <th className="py-2.5 px-4 font-medium">Supervisor</th>
                <th className="py-2.5 px-4 font-medium">Origin</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.workOrders.map((wo) => (
                <tr key={wo.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900">{wo.orderNumber}</td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">
                      {wo.productName} ({wo.packSizeLabel})
                    </div>
                    {wo.materialShortageNote && (
                      <div className="text-xs text-red-700 mt-0.5">{wo.materialShortageNote}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{wo.plannedQty}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{wo.producedQty}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">{wo.wastagePct}%</td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      label={wo.stage}
                      tone={wo.stage === 'Completed' ? 'success' : wo.stage === 'Delayed' ? 'danger' : 'warning'}
                    />
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{wo.supervisorName}</td>
                  <td className="py-2.5 px-4">
                    <RecordOriginText isDemo={wo.isDemo} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {wo.stage !== 'Completed' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleCompleteWorkOrder(wo.id, wo.plannedQty)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Complete Run
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">Logged</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Bill of Materials Viewer */}
      <Panel>
        <PanelHeader
          title="Bill of Materials (BOM) Standard Recipe"
          subtitle="Ingredient requirement per 100 kg finished weight across all 20 products"
          action={
            <Select
              aria-label="Select product to view BOM"
              value={selectedBomProductId}
              onChange={(e) => setSelectedBomProductId(e.target.value)}
              className="w-60"
            >
              {data.finishedProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category})
                </option>
              ))}
            </Select>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Raw Material</th>
                <th className="py-2.5 px-4 font-medium text-right">Required per 100 kg</th>
                <th className="py-2.5 px-4 font-medium text-right">Current Plant Stock</th>
                <th className="py-2.5 px-4 font-medium text-right">Coverage (100 kg runs)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bomForProduct.map((b) => {
                const rm = data.rawMaterials.find((r) => r.id === b.rawMaterialId);
                const runsPossible = rm ? Math.floor(rm.currentStock / b.qtyPer100Kg) : 0;
                return (
                  <tr key={b.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{b.rawMaterialName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {b.qtyPer100Kg} {b.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {rm ? `${rm.currentStock} ${rm.unit}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      <StatusText label={`${runsPossible} batches`} tone={runsPossible < 3 ? 'warning' : 'success'} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={showModal}
        title="Schedule New Production Work Order"
        subtitle="Automatically checks BOM raw material inventory before scheduling"
        onClose={() => setShowModal(false)}
      >
        <form onSubmit={handleCreateWorkOrder} className="space-y-4">
          <div>
            <FieldLabel htmlFor="wo-sku">Finished SKU</FieldLabel>
            <Select id="wo-sku" value={skuId} onChange={(e) => setSkuId(e.target.value)} required>
              {data.skus.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.productName} — {s.packSizeLabel} ({s.skuCode}, Stock: {s.currentStock})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="wo-qty">Planned Packs</FieldLabel>
              <Input
                id="wo-qty"
                type="number"
                min={50}
                value={plannedQty}
                onChange={(e) => setPlannedQty(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="wo-end">Target Completion</FieldLabel>
              <Input
                id="wo-end"
                type="date"
                value={scheduledEnd}
                onChange={(e) => setScheduledEnd(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="wo-sup">Line Supervisor</FieldLabel>
            <Select id="wo-sup" value={supervisorName} onChange={(e) => setSupervisorName(e.target.value)}>
              <option value="Priya Kulkarni">Priya Kulkarni</option>
              <option value="Neha Chavan">Neha Chavan</option>
              <option value="Omkar Shinde">Omkar Shinde</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Factory className="w-4 h-4" aria-hidden="true" />
              Create Work Order
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// QUALITY CONTROL
// ==========================================

export function QualityControlView({ data, onRefresh }: SharedProps) {
  const [showModal, setShowModal] = useState(false);
  const [batchId, setBatchId] = useState(data.batches[0]?.id ?? '');
  const [moisturePct, setMoisturePct] = useState('2.1');
  const [crispnessScore, setCrispnessScore] = useState('92');
  const [wastagePct, setWastagePct] = useState('2.3');
  const [result, setResult] = useState<'Approved' | 'Hold' | 'Rejected'>('Approved');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleLogInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest('/api/quality-inspections', {
        method: 'POST',
        body: {
          batchId,
          inspectedBy: 'Meera Joshi',
          moisturePct: Number(moisturePct),
          crispnessScore: Number(crispnessScore),
          packagingSealOk: result === 'Approved',
          hygienePass: result !== 'Rejected',
          wastagePct: Number(wastagePct),
          result,
          remarks: remarks || 'Lab moisture, seal, and hygiene check completed.',
        },
      });
      onRefresh(next);
      setSuccess(`Logged QC inspection (${result}) and updated batch release status.`);
      setShowModal(false);
      setRemarks('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save inspection.');
    } finally {
      setBusy(false);
    }
  };

  const approvedCount = data.qualityInspections.filter((q) => q.result === 'Approved').length;
  const passRate =
    data.qualityInspections.length > 0 ? Math.round((approvedCount / data.qualityInspections.length) * 100) : 0;
  const avgWastage =
    data.qualityInspections.length > 0
      ? (data.qualityInspections.reduce((s, q) => s + q.wastagePct, 0) / data.qualityInspections.length).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Quality Control & FSSAI Compliance</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Moisture, crispness, nitrogen seal integrity, and wastage inspections directly gating FEFO batch dispatch.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowModal(true)}>
          <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
          Log QC Inspection
        </Button>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Total Inspections" value={String(data.qualityInspections.length)} note="FSSAI plant lab register" />
        <KpiMetric label="Approval Rate" value={`${passRate}%`} tone={passRate >= 80 ? 'positive' : 'warning'} note={`${approvedCount} approved lots`} />
        <KpiMetric
          label="Hold / Rejected Lots"
          value={String(data.qualityInspections.length - approvedCount)}
          tone="danger"
          note="Quarantined from sales dispatch"
        />
        <KpiMetric
          label="Average Wastage"
          value={`${avgWastage}%`}
          tone={Number(avgWastage) > data.settings.thresholds.wastageThresholdPct ? 'warning' : 'neutral'}
          note={`Alert threshold: ${data.settings.thresholds.wastageThresholdPct}%`}
        />
      </div>

      <Panel>
        <PanelHeader title="Quality Inspection Register" subtitle="Linked directly to finished product batches" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Inspection</th>
                <th className="py-2.5 px-4 font-medium">Batch · Product</th>
                <th className="py-2.5 px-4 font-medium text-right">Moisture %</th>
                <th className="py-2.5 px-4 font-medium text-right">Crispness</th>
                <th className="py-2.5 px-4 font-medium text-right">Wastage %</th>
                <th className="py-2.5 px-4 font-medium">Seal · Hygiene</th>
                <th className="py-2.5 px-4 font-medium">Result</th>
                <th className="py-2.5 px-4 font-medium">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.qualityInspections.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900">
                    {q.inspectionCode}
                    <div className="text-slate-400 font-normal">{q.inspectionDate}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{q.productName}</div>
                    <div className="text-xs text-slate-500 font-mono">{q.batchCode}</div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.moisturePct}%</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.crispnessScore}/100</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{q.wastagePct}%</td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    {q.packagingSealOk ? 'Seal OK' : 'Seal Fail'} · {q.hygienePass ? 'Hygiene Pass' : 'Hygiene Fail'}
                  </td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      label={q.result}
                      tone={q.result === 'Approved' ? 'success' : q.result === 'Hold' ? 'warning' : 'danger'}
                    />
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600 max-w-xs">{q.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={showModal}
        title="Log Quality Control Inspection"
        subtitle="Automatically updates batch approval or quarantine status and triggers wastage alerts"
        onClose={() => setShowModal(false)}
      >
        <form onSubmit={handleLogInspection} className="space-y-4">
          <div>
            <FieldLabel htmlFor="qc-batch">Target Batch</FieldLabel>
            <Select id="qc-batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
              {data.batches.slice(0, 25).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} — {b.productName} ({b.packSizeLabel}) · {b.qcStatus}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel htmlFor="qc-m">Moisture (%)</FieldLabel>
              <Input id="qc-m" type="number" step="0.1" value={moisturePct} onChange={(e) => setMoisturePct(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="qc-c">Crispness (0–100)</FieldLabel>
              <Input id="qc-c" type="number" min={0} max={100} value={crispnessScore} onChange={(e) => setCrispnessScore(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="qc-w">Wastage (%)</FieldLabel>
              <Input id="qc-w" type="number" step="0.1" value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} required />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="qc-res">Release Decision</FieldLabel>
            <Select id="qc-res" value={result} onChange={(e) => setResult(e.target.value as typeof result)}>
              <option value="Approved">Approved (Release to FEFO Pool)</option>
              <option value="Hold">Hold (Quarantine Pending Review)</option>
              <option value="Rejected">Rejected (Block Dispatch)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="qc-rem">Lab Remarks</FieldLabel>
            <Textarea id="qc-rem" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Oil peroxide value, pouch seal vacuum check..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save Inspection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
