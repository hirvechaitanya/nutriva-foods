import React, { useMemo, useState } from 'react';
import { ImageIcon, Lock, Package, Plus, RefreshCw, Search, ShieldAlert, Upload } from 'lucide-react';
import { apiRequest, formatInr, formatInrExact, type BootstrapPayload } from '../../lib/api';
import { daysBetweenIso } from '../../lib/businessRules';
import { PRODUCT_CATEGORIES, type ProductCategory } from '../../types/erp';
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
} from '../ui/primitives';

interface SharedProps {
  data: BootstrapPayload;
  onRefresh: (next: BootstrapPayload) => void;
  onNavigate?: (moduleId: string) => void;
}

// ==========================================
// 1. RAW MATERIAL INVENTORY (STRICTLY TEXT-ONLY, ZERO IMAGES)
// ==========================================

export function RawMaterialsView({ data, onRefresh }: SharedProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [delta, setDelta] = useState('100');
  const [reason, setReason] = useState('GRN-MANUAL');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const categories = ['All', 'Produce', 'Flour & Grains', 'Oils & Dairy', 'Spices & Sweeteners', 'Nuts & Pulses', 'Packaging'];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.rawMaterials.filter((rm) => {
      if (catFilter !== 'All' && rm.category !== catFilter) return false;
      if (q && !`${rm.code} ${rm.name} ${rm.supplierName} ${rm.storageZone}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.rawMaterials, search, catFilter]);

  const selectedRm = data.rawMaterials.find((r) => r.id === selectedId) ?? null;

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRm) return;
    setError(null);
    setBusy(true);
    try {
      const next = await apiRequest(`/api/raw-materials/${selectedRm.id}/adjust`, {
        method: 'POST',
        body: { quantityDelta: Number(delta), mode: 'restock', reason },
      });
      onRefresh(next);
      setSuccess(`Updated stock for ${selectedRm.name} (${Number(delta) > 0 ? '+' : ''}${delta} ${selectedRm.unit}).`);
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock adjustment failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (rmId: string, diff: number) => {
    setError(null);
    try {
      const next = await apiRequest(`/api/raw-materials/${rmId}/adjust`, {
        method: 'POST',
        body: { quantityDelta: diff, mode: 'reconcile', reason: 'PHYSICAL-AUDIT-SYNC' },
      });
      onRefresh(next);
      setSuccess('Reconciled raw material stock with physical audit count.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation failed.');
    }
  };

  const lowCount = data.rawMaterials.filter((r) => r.currentStock <= r.minStock).length;
  const varianceCount = data.rawMaterials.filter((r) => Math.abs(r.physicalAuditStock - r.currentStock) > 0.01).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Raw Material Inventory</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Text-only ingredient & packaging material ledger valued strictly at recorded cost. Negative stock is blocked.
          </p>
        </div>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Tracked Raw Materials" value={String(data.rawMaterials.length)} note="Text records only · Zero images" />
        <KpiMetric
          label="Total Raw Stock Value (At Cost)"
          value={formatInr(data.computed.rawInventoryValuation.totalValueAtCost)}
          note="Quantity × Recorded Unit Cost"
        />
        <KpiMetric
          label="Below Minimum Threshold"
          value={String(lowCount)}
          tone={lowCount > 0 ? 'warning' : 'positive'}
          note="Triggers automated reorder warnings"
        />
        <KpiMetric
          label="Audit Discrepancies"
          value={String(varianceCount)}
          tone={varianceCount > 0 ? 'danger' : 'positive'}
          note="System count vs physical weighbridge"
        />
      </div>

      <Panel>
        <PanelHeader
          title="Raw Materials Register"
          subtitle="All 17 core ingredients and packaging consumables"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                <Input
                  aria-label="Search raw materials"
                  placeholder="Search material, code, zone..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 w-56"
                />
              </div>
              <Select
                aria-label="Filter raw materials by category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="w-44"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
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
                <th className="py-2.5 px-4 font-medium">Code</th>
                <th className="py-2.5 px-4 font-medium">Material Name</th>
                <th className="py-2.5 px-4 font-medium">Category · Zone</th>
                <th className="py-2.5 px-4 font-medium text-right">Stock</th>
                <th className="py-2.5 px-4 font-medium text-right">Min Stock</th>
                <th className="py-2.5 px-4 font-medium text-right">Unit Cost</th>
                <th className="py-2.5 px-4 font-medium text-right">Value (Cost)</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((rm) => {
                const isLow = rm.currentStock <= rm.minStock;
                const diff = Math.round((rm.physicalAuditStock - rm.currentStock) * 100) / 100;
                return (
                  <tr key={rm.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700">{rm.code}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{rm.name}</div>
                      <div className="text-xs text-slate-500">{rm.supplierName}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {rm.category} · {rm.storageZone}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {rm.currentStock} {rm.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {rm.minStock} {rm.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatInrExact(rm.unitCost)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatInr(rm.currentStock * rm.unitCost)}
                    </td>
                    <td className="py-2.5 px-4">
                      {Math.abs(diff) > 0.01 ? (
                        <StatusText label={`Audit Variance (${diff})`} tone="danger" />
                      ) : isLow ? (
                        <StatusText label="Low Stock" tone="warning" />
                      ) : (
                        <StatusText label="Nominal" tone="success" />
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {Math.abs(diff) > 0.01 && (
                          <Button variant="outline" size="sm" onClick={() => handleReconcile(rm.id, diff)}>
                            Reconcile
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedId(rm.id);
                            setDelta('100');
                          }}
                        >
                          Adjust
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Recent Stock Movements */}
      <Panel>
        <PanelHeader
          title="Recent Stock Movement Ledger"
          subtitle="Immutable purchase GRN, production issue, dispatch, return, and audit history"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Reference</th>
                <th className="py-2.5 px-4 font-medium">Item</th>
                <th className="py-2.5 px-4 font-medium">Movement</th>
                <th className="py-2.5 px-4 font-medium text-right">Qty Delta</th>
                <th className="py-2.5 px-4 font-medium text-right">Unit Cost</th>
                <th className="py-2.5 px-4 font-medium">Performed By</th>
                <th className="py-2.5 px-4 font-medium">Origin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.stockMovements.slice(0, 12).map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-4 font-mono text-xs text-slate-800">{m.referenceCode}</td>
                  <td className="py-2 px-4 text-slate-900">{m.itemName}</td>
                  <td className="py-2 px-4 text-xs text-slate-600">{m.movementType}</td>
                  <td className={`py-2 px-4 text-right font-mono tabular-nums font-medium ${m.quantityDelta < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">{formatInrExact(m.unitCost)}</td>
                  <td className="py-2 px-4 text-xs text-slate-600">{m.performedBy}</td>
                  <td className="py-2 px-4">
                    <RecordOriginText isDemo={m.isDemo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={Boolean(selectedRm)}
        title={selectedRm ? `Adjust Stock — ${selectedRm.name}` : 'Adjust Stock'}
        subtitle={selectedRm ? `Current stock: ${selectedRm.currentStock} ${selectedRm.unit}. Negative stock is strictly prevented.` : ''}
        onClose={() => setSelectedId(null)}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rm-delta">Quantity Change (+ to add, − to deduct)</FieldLabel>
            <Input
              id="rm-delta"
              type="number"
              step="0.5"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="rm-reason">Reference / GRN Note</FieldLabel>
            <Input
              id="rm-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSelectedId(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save Stock Update
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ==========================================
// 2. FINISHED PRODUCT INVENTORY (20 PRODUCTS + MULTI-SIZE SKUs + PACKAGING STUDIO)
// ==========================================

export function FinishedProductsView({ data, onRefresh, onNavigate }: SharedProps) {
  const [category, setCategory] = useState<'All' | ProductCategory>('All');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'catalog' | 'skus'>('catalog');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const hasOfficialLogo = Boolean(data.settings.officialLogoUrl);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.finishedProducts.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (q && !`${p.name} ${p.productCode} ${p.category} ${p.flavorProfile}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.finishedProducts, category, search]);

  const filteredSkus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.skus.filter((s) => {
      if (category !== 'All' && s.category !== category) return false;
      if (q && !`${s.skuCode} ${s.productName} ${s.packSizeLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.skus, category, search]);

  const generatePackaging = async (productId?: string) => {
    setError(null);
    setSuccess(null);
    setBusyId(productId || 'all');
    try {
      const res = await apiRequest<BootstrapPayload & { generatedCount?: number }>('/api/brand/packaging/generate', {
        method: 'POST',
        body: { productId },
      });
      onRefresh(res);
      setSuccess(
        productId
          ? 'Generated and cached original NUTRIVA Foods packaging artwork using the exact official logo.'
          : `Generated and saved packaging artwork for ${res.generatedCount ?? 20} finished product(s). Stored once and reused across the ERP.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Packaging generation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const reconcileSku = async (skuId: string) => {
    setError(null);
    try {
      const next = await apiRequest(`/api/skus/${skuId}/reconcile`, { method: 'POST' });
      onRefresh(next);
      setSuccess('Reconciled finished SKU count to physical warehouse audit.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation failed.');
    }
  };

  const generatedTotal = data.finishedProducts.filter((p) => Boolean(p.packagingImageUrl)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Finished Product Inventory</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            All 20 NUTRIVA Foods products across 4 snack categories with independent multi-size SKUs, cost valuation, and official-logo packaging studio.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setViewMode('catalog')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              viewMode === 'catalog' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            20 Products & Packaging
          </button>
          <button
            type="button"
            onClick={() => setViewMode('skus')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              viewMode === 'skus' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All {data.skus.length} Multi-Size SKUs
          </button>
        </div>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      {/* Packaging Asset Governance Banner */}
      <Panel className="p-4 flex flex-wrap items-center justify-between gap-4 bg-slate-50/80">
        <div className="flex items-start gap-3">
          {hasOfficialLogo ? (
            <ImageIcon className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {hasOfficialLogo
                ? `Official NUTRIVA Foods Logo Active · ${generatedTotal} / 20 Packaging Images Stored`
                : 'Packaging Image Generation Locked Until Official Logo Is Supplied'}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {hasOfficialLogo
                ? 'Each original packaging image embeds your exact uploaded official logo, is generated once, stored on disk, and reused with lazy loading.'
                : 'Currently using clean temporary text-based branding. Upload the official NUTRIVA Foods logo in Settings & Brand Assets to unlock consistent packaging generation for all 20 finished products.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasOfficialLogo ? (
            <Button size="sm" onClick={() => generatePackaging()} disabled={busyId !== null}>
              <RefreshCw className={`w-3.5 h-3.5 ${busyId === 'all' ? 'animate-spin' : ''}`} aria-hidden="true" />
              {generatedTotal === 20 ? 'Verify All 20 Cached' : 'Generate All 20 Packaging Images'}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => onNavigate?.('settings')}>
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload Official Logo
            </Button>
          )}
        </div>
      </Panel>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetric label="Finished Products" value={String(data.finishedProducts.length)} note="5 Potato Chips · 5 Biscuits · 5 Namkeen · 5 Roasted" />
        <KpiMetric label="Independent Pack SKUs" value={String(data.skus.length)} note="Separate stock, price, cost, batch & sales" />
        <KpiMetric
          label="FG Inventory Value (At Cost)"
          value={formatInr(data.computed.finishedInventoryValuation.totalValueAtCost)}
          note="Strictly valued at recorded manufacturing cost"
        />
        <KpiMetric
          label="Low Stock SKUs"
          value={String(data.skus.filter((s) => s.currentStock <= s.minStock).length)}
          tone="warning"
          note="At or below minimum safety stock"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
          <Input
            aria-label="Search finished products"
            placeholder="Search product or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(['All', ...PRODUCT_CATEGORIES] as Array<'All' | ProductCategory>).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                category === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'catalog' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProducts.map((prod) => {
            const totalUnits = (prod.skus ?? []).reduce((s, k) => s + k.currentStock, 0);
            const totalCostVal = (prod.skus ?? []).reduce((s, k) => s + k.currentStock * k.manufacturingCost, 0);
            return (
              <Panel key={prod.id} className="overflow-hidden flex flex-col">
                <div className="p-4 flex gap-4 border-b border-slate-100">
                  <div className="w-24 h-28 rounded-md border border-slate-200 bg-slate-50 shrink-0 overflow-hidden flex items-center justify-center">
                    {prod.packagingImageUrl ? (
                      <img
                        src={prod.packagingImageUrl}
                        alt={`NUTRIVA Foods ${prod.name} packaging`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="text-center px-2">
                        <Package className="w-5 h-5 text-slate-400 mx-auto" aria-hidden="true" />
                        <div className="text-[10px] text-slate-500 mt-1 leading-tight">
                          {hasOfficialLogo ? 'Ready to generate' : 'Awaiting logo'}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">
                      {prod.category} · {prod.productCode}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{prod.name}</h3>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{prod.flavorProfile}</p>
                    <div className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                      Shelf life {prod.shelfLifeDays}d · {totalUnits.toLocaleString('en-IN')} packs · Cost Val {formatInr(totalCostVal)}
                    </div>
                  </div>
                </div>
                <div className="px-4 py-2.5 bg-slate-50/60 divide-y divide-slate-100 flex-1">
                  {(prod.skus ?? []).map((sku) => (
                    <div key={sku.id} className="py-1.5 flex items-center justify-between text-xs gap-2">
                      <div>
                        <span className="font-mono font-medium text-slate-800">{sku.packSizeLabel}</span>
                        <span className="text-slate-400 ml-1.5">{sku.skuCode}</span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-700">
                        {sku.currentStock} pks · MRP ₹{sku.sellingPrice} · Cost ₹{sku.manufacturingCost}
                      </div>
                    </div>
                  ))}
                </div>
                {hasOfficialLogo && !prod.packagingImageUrl && (
                  <div className="px-4 py-2.5 border-t border-slate-100 flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => generatePackaging(prod.id)}
                      disabled={busyId !== null}
                    >
                      Generate Packaging
                    </Button>
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4 font-medium">SKU Code</th>
                  <th className="py-2.5 px-4 font-medium">Product · Size</th>
                  <th className="py-2.5 px-4 font-medium text-right">Stock</th>
                  <th className="py-2.5 px-4 font-medium text-right">Min</th>
                  <th className="py-2.5 px-4 font-medium text-right">Mfg Cost</th>
                  <th className="py-2.5 px-4 font-medium text-right">Sell Price</th>
                  <th className="py-2.5 px-4 font-medium text-right">Value (Cost)</th>
                  <th className="py-2.5 px-4 font-medium">Last Sold</th>
                  <th className="py-2.5 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSkus.map((sku) => {
                  const hasVar = sku.physicalAuditStock !== sku.currentStock;
                  return (
                    <tr key={sku.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-800">{sku.skuCode}</td>
                      <td className="py-2.5 px-4">
                        <span className="font-medium text-slate-900">{sku.productName}</span>
                        <span className="text-xs text-slate-500 ml-1.5">{sku.packSizeLabel}</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">{sku.currentStock}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">{sku.minStock}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">₹{sku.manufacturingCost.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">₹{sku.sellingPrice.toFixed(2)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                        {formatInr(sku.currentStock * sku.manufacturingCost)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{sku.lastSoldDate}</td>
                      <td className="py-2.5 px-4 text-right">
                        {hasVar ? (
                          <Button variant="outline" size="sm" onClick={() => reconcileSku(sku.id)}>
                            Fix Variance ({sku.physicalAuditStock - sku.currentStock})
                          </Button>
                        ) : sku.currentStock <= sku.minStock ? (
                          <StatusText label="Low Stock" tone="warning" />
                        ) : (
                          <StatusText label="Healthy" tone="success" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

// ==========================================
// 3. WORK-IN-PROGRESS (WIP) INVENTORY
// ==========================================

export function WipInventoryView({ data, onNavigate }: SharedProps) {
  const activeOrders = data.workOrders.filter((w) => w.stage !== 'Completed');
  const stages = ['Planned', 'Frying / Baking', 'Seasoning & Blending', 'Cooling & QC', 'Packaging', 'Delayed'] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Work-in-Progress (WIP) Inventory</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Live Pune plant floor pipeline tracking active batches from Frying/Baking through Seasoning, Cooling & Packaging.
          </p>
        </div>
        <Button size="sm" onClick={() => onNavigate?.('manufacturing')}>
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Manage Production Floor
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {stages.map((stage) => {
          const items = activeOrders.filter((w) => w.stage === stage);
          return (
            <Panel key={stage} className="flex flex-col">
              <PanelHeader
                title={stage}
                subtitle={`${items.length} active batch run(s)`}
                action={
                  <StatusText
                    label={stage === 'Delayed' ? 'Attention' : 'Active'}
                    tone={stage === 'Delayed' ? 'danger' : 'neutral'}
                  />
                }
              />
              <div className="p-4 space-y-3 flex-1">
                {items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No batches currently in {stage}.</p>
                ) : (
                  items.map((wo) => {
                    const pct = wo.plannedQty > 0 ? Math.round((wo.producedQty / wo.plannedQty) * 100) : 0;
                    return (
                      <div key={wo.id} className="p-3 rounded-md bg-slate-50 border border-slate-200/70 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-800">{wo.orderNumber}</span>
                          <span className="font-mono tabular-nums text-slate-500">{pct}%</span>
                        </div>
                        <div className="text-sm font-medium text-slate-900">
                          {wo.productName} ({wo.packSizeLabel})
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {wo.producedQty} / {wo.plannedQty} packs · Wastage {wo.wastagePct}%
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${stage === 'Delayed' ? 'bg-red-600' : 'bg-emerald-700'}`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        {wo.materialShortageNote && (
                          <div className="text-xs text-red-700 pt-1">{wo.materialShortageNote}</div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

// ==========================================
// 4. BATCH & EXPIRY MANAGEMENT (FEFO)
// ==========================================

export function BatchExpiryView({ data, onRefresh }: SharedProps) {
  const [filter, setFilter] = useState<'all' | 'expiring' | 'expired' | 'quarantined'>('all');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return data.batches.filter((b) => {
      if (b.availableQty <= 0 && filter !== 'all') return false;
      const days = daysBetweenIso(data.todayIso, b.expiryDate);
      if (filter === 'expired') return days < 0;
      if (filter === 'expiring') return days >= 0 && days <= data.settings.thresholds.expiryWarningDays;
      if (filter === 'quarantined') return b.qcStatus !== 'Approved';
      return true;
    });
  }, [data.batches, data.todayIso, data.settings.thresholds.expiryWarningDays, filter]);

  const updateBatchStatus = async (batchId: string, qcStatus: 'Approved' | 'Quarantined') => {
    setError(null);
    try {
      const next = await apiRequest(`/api/batches/${batchId}/quarantine`, {
        method: 'PATCH',
        body: { qcStatus },
      });
      onRefresh(next);
      setSuccess(`Updated batch status to ${qcStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update batch.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Batch & Expiry Management (FEFO)</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Sorted strictly First-Expired, First-Out. Expired and quarantined lots are automatically blocked from dispatch.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(
            [
              { id: 'all', label: 'All FEFO Lots' },
              { id: 'expiring', label: `Expiring ≤${data.settings.thresholds.expiryWarningDays}d` },
              { id: 'expired', label: 'Expired' },
              { id: 'quarantined', label: 'QC Hold / Quarantined' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                filter === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && <InlineBanner tone="error" message={error} onClose={() => setError(null)} />}
      {success && <InlineBanner tone="success" message={success} onClose={() => setSuccess(null)} />}

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4 font-medium">Batch Code</th>
                <th className="py-2.5 px-4 font-medium">Product · SKU</th>
                <th className="py-2.5 px-4 font-medium">Mfg Date</th>
                <th className="py-2.5 px-4 font-medium">Expiry Date</th>
                <th className="py-2.5 px-4 font-medium text-right">Available</th>
                <th className="py-2.5 px-4 font-medium">Zone</th>
                <th className="py-2.5 px-4 font-medium">QC / FEFO Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 40).map((b) => {
                const days = daysBetweenIso(data.todayIso, b.expiryDate);
                return (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900">{b.batchCode}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{b.productName}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {b.skuCode} · {b.packSizeLabel}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{b.manufactureDate}</td>
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-800">{b.expiryDate}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">{b.availableQty}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{b.warehouseZone}</td>
                    <td className="py-2.5 px-4">
                      {days < 0 ? (
                        <StatusText label={`Expired (${Math.abs(days)}d ago) · Dispatch Blocked`} tone="danger" />
                      ) : b.qcStatus !== 'Approved' ? (
                        <StatusText label={`${b.qcStatus} · Hold`} tone="danger" />
                      ) : days <= data.settings.thresholds.expiryWarningDays ? (
                        <StatusText label={`Priority FEFO (${days}d left)`} tone="warning" />
                      ) : (
                        <StatusText label={`Approved (${days}d shelf)`} tone="success" />
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {b.qcStatus === 'Approved' ? (
                        <Button variant="outline" size="sm" onClick={() => updateBatchStatus(b.id, 'Quarantined')}>
                          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                          Quarantine
                        </Button>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => updateBatchStatus(b.id, 'Approved')}>
                          Approve Lot
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
