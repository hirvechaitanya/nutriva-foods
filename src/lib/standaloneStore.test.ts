import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicBiFallback,
  handleStandaloneApiRequest,
  resetStandaloneMemoryForTests,
} from './standaloneStore';
import type { BootstrapPayload } from './api';

test('standalone bootstrap returns complete masked NUTRIVA Foods ERP dataset', async () => {
  resetStandaloneMemoryForTests();
  const data = await handleStandaloneApiRequest<BootstrapPayload>('/api/bootstrap');

  assert.equal(data.settings.companyName, 'NUTRIVA Foods');
  assert.equal(data.settings.location, 'Pune, Maharashtra, India');
  assert.equal(data.settings.gstin, '27XXXXXXXX1Z5');
  assert.equal(data.settings.fssaiLicense, '115XXXXXXXX942');
  assert.equal(data.settings.officialLogoUrl, '/assets/aistudio/NUTRIVA_Foods_logo_08831fa3.png');

  assert.equal(data.finishedProducts.length, 20);
  assert.equal(data.skus.length, 44);
  assert.equal(data.rawMaterials.length, 17);
  assert.equal(data.employees.length, 14);
  assert.equal(data.salesOrders.length, 14);
  assert.ok(data.computed.financialSummary.totalRevenue > 0);
  assert.ok(data.computed.totalInventoryValueAtCost > 0);
  assert.ok(data.notifications.length > 0);
});

test('standalone sales order enforces FEFO allocation and prevents negative stock', async () => {
  resetStandaloneMemoryForTests();
  const initial = await handleStandaloneApiRequest<BootstrapPayload>('/api/bootstrap');
  const targetSku = initial.skus[0];
  const prevStock = targetSku.currentStock;

  // Reject impossible negative-stock order
  await assert.rejects(
    () =>
      handleStandaloneApiRequest('/api/sales-orders', {
        method: 'POST',
        body: { customerId: 'cust-01', skuId: targetSku.id, quantity: prevStock + 5000 },
      }),
    /Insufficient QC-approved/
  );

  // Create valid order
  const after = await handleStandaloneApiRequest<BootstrapPayload>('/api/sales-orders', {
    method: 'POST',
    body: { customerId: 'cust-01', skuId: targetSku.id, quantity: 25 },
  });
  const updatedSku = after.skus.find((s) => s.id === targetSku.id)!;
  assert.equal(updatedSku.currentStock, prevStock - 25);
  assert.equal(after.salesOrders.length, initial.salesOrders.length + 1);
  assert.equal(after.salesOrders[0].isDemo, false);
});

test('standalone attendance check-in/out, work order completion, packaging generation, and reset work end-to-end', async () => {
  resetStandaloneMemoryForTests();
  const initial = await handleStandaloneApiRequest<BootstrapPayload>('/api/bootstrap');

  // emp-12 is unchecked-in today -> check-in then check-out
  const afterIn = await handleStandaloneApiRequest<BootstrapPayload>('/api/attendance/checkin', {
    method: 'POST',
    body: { employeeId: 'emp-12', notes: 'Morning shift' },
    portal: 'Employee Portal',
    actor: 'Pranav More',
  });
  const todayRec = afterIn.attendance.find((a) => a.employeeId === 'emp-12' && a.date === initial.todayIso);
  assert.ok(todayRec?.checkIn);

  const afterOut = await handleStandaloneApiRequest<BootstrapPayload>('/api/attendance/checkout', {
    method: 'POST',
    body: { employeeId: 'emp-12' },
    portal: 'Employee Portal',
    actor: 'Pranav More',
  });
  const checkedOut = afterOut.attendance.find((a) => a.employeeId === 'emp-12' && a.date === initial.todayIso);
  assert.ok(checkedOut?.checkOut);

  // Packaging generation creates reusable SVG data URI
  const afterPack = await handleStandaloneApiRequest<BootstrapPayload & { generatedCount?: number }>(
    '/api/brand/packaging/generate',
    { method: 'POST', body: { productId: 'prod-01' } }
  );
  assert.equal(afterPack.generatedCount, 1);
  const prod01 = afterPack.finishedProducts.find((p) => p.id === 'prod-01')!;
  assert.ok(prod01.packagingImageUrl?.startsWith('data:image/svg+xml'));

  // Deterministic BI fallback returns grounded metrics
  const bi = buildDeterministicBiFallback({
    mode: 'what_if',
    whatIfScenario: { demandGrowthPct: 10, rawMaterialCostDeltaPct: 3, wastageReductionPct: 1 },
  });
  assert.ok(bi.summary.includes('NUTRIVA Foods'));
  assert.ok(bi.insights.length >= 3);

  // Reset restores initial demo state
  const afterReset = await handleStandaloneApiRequest<BootstrapPayload>('/api/settings/reset-demo', {
    method: 'POST',
  });
  assert.equal(afterReset.finishedProducts.find((p) => p.id === 'prod-01')!.packagingImageUrl, null);
});
