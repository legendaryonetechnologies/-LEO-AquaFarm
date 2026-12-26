import { describe, it, expect } from 'vitest';
import { createSeedData } from '../data/seed';
import {
  computeBatchFeedUsage,
  computeBatchReconciliation,
  computeFeedStock,
  computeHarvestLotAllocation,
  computeReturnableFeedQty,
  computeSaleTotals,
  getActiveBatchesForPond,
} from '../lib/selectors';
import { validateBackupIntegrity } from '../lib/validation';

describe('LEO AquaFarm domain calculations & integrity', () => {
  it('computes feed stock accurately with receipts, issues, returns, and adjustments', () => {
    const seed = createSeedData();
    const item1 = seed.feedItems.find((i) => i.id === 'item_1')!;
    // opening 400 + receipt 500 - issue 320 - issue 260 + return 40 + adj(-10) = 350
    const stats = computeFeedStock(item1, seed.feedTransactions);
    expect(stats.received).toBe(500);
    expect(stats.issued).toBe(580);
    expect(stats.returned).toBe(40);
    expect(stats.adjusted).toBe(-10);
    expect(stats.onHand).toBe(350);
    expect(stats.derivedStatus).toBe('Available');
  });

  it('prevents over-returning feed beyond net issued for a batch', () => {
    const seed = createSeedData();
    // item_1 on bat_1: issued 320, returned 40 => max returnable = 280
    expect(computeReturnableFeedQty('item_1', 'bat_1', seed.feedTransactions)).toBe(280);
  });

  it('reconciles batch feed usage and net cost from posted snapshots', () => {
    const seed = createSeedData();
    const usage = computeBatchFeedUsage('bat_1', seed.feedTransactions);
    // item_1: (320 - 40)*92 = 25760; item_2: 720*84 = 60480; item_3: 560*88 = 49280
    expect(usage.netFeedCost).toBe(25760 + 60480 + 49280);
  });

  it('tracks harvest lot allocation excluding reversed sales', () => {
    const seed = createSeedData();
    const lot4 = seed.harvests.find((h) => h.id === 'har_4')!;
    // lot4 = 1850 kg; sale_5 = 1200 kg (Paid); sale_7 = 300 kg (Reversed, excluded)
    const alloc = computeHarvestLotAllocation(lot4, seed.sales);
    expect(alloc.allocatedWeight).toBe(1200);
    expect(alloc.availableWeight).toBe(650);
    expect(alloc.isSellable).toBe(true);
  });

  it('prevents selling non-accepted (Held/Rejected) harvest lots', () => {
    const seed = createSeedData();
    const heldLot = seed.harvests.find((h) => h.disposition === 'Held')!;
    const alloc = computeHarvestLotAllocation(heldLot, seed.sales);
    expect(alloc.isSellable).toBe(false);
    expect(alloc.availableWeight).toBe(0);
  });

  it('computes invoice effective net, paid, and balance due with returns', () => {
    const seed = createSeedData();
    const sale4 = seed.sales.find((s) => s.id === 'sale_4')!;
    // netAmount 107500 - return 8600 = 98900; paid 0 => balanceDue 98900
    const totals = computeSaleTotals(sale4);
    expect(totals.effectiveNet).toBe(98900);
    expect(totals.totalPaid).toBe(0);
    expect(totals.balanceDue).toBe(98900);
  });

  it('computes full batch profitability margin', () => {
    const seed = createSeedData();
    const bat1 = seed.batches.find((b) => b.id === 'bat_1')!;
    const recon = computeBatchReconciliation(bat1, seed);
    expect(recon.totalHarvestWeight).toBe(950 + 420 + 65);
    expect(recon.feedCost).toBe(135520);
    expect(recon.otherExpenses).toBe(46000 + 28500 + 14000);
    expect(recon.netRevenue).toBe(289000 + 107500 - 8600);
    expect(recon.margin).toBe(recon.netRevenue - (recon.feedCost + recon.otherExpenses));
  });

  it('detects multiple active batches on subdivided pond', () => {
    const seed = createSeedData();
    const active = getActiveBatchesForPond('pond_6', seed.batches);
    expect(active.length).toBe(2);
    expect(active.every((b) => Boolean(b.subdivisionLabel))).toBe(true);
  });

  it('validates seed backup integrity and rejects broken references', () => {
    const seed = createSeedData();
    expect(validateBackupIntegrity(seed).ok).toBe(true);

    const broken = createSeedData();
    broken.batches[0].pondId = 'missing_pond_id';
    const check = validateBackupIntegrity(broken);
    expect(check.ok).toBe(false);
    expect(check.errors.some((e) => e.includes('missing_pond_id'))).toBe(true);
  });
});
