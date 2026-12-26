import type {
  AppDataState,
  CultureBatch,
  FeedItem,
  FeedItemStatus,
  FeedTransaction,
  HarvestLot,
  SaleInvoice,
  SaleStatus,
} from '../types/domain';
import { roundMoney, todayISO } from './format';

/**
 * Derive current stock on hand for a feed/supply item from opening stock + posted transactions.
 * Returned stock increases onHand; Issue decreases onHand; Receipt increases onHand; Adjustment is signed.
 */
export function computeFeedStock(item: FeedItem, transactions: FeedTransaction[]): {
  received: number;
  issued: number;
  returned: number;
  adjusted: number;
  onHand: number;
  stockValue: number;
  derivedStatus: FeedItemStatus;
  isExpired: boolean;
  isExpiringSoon: boolean;
} {
  let received = 0;
  let issued = 0;
  let returned = 0;
  let adjusted = 0;

  for (const tx of transactions) {
    if (tx.itemId !== item.id || tx.status !== 'Posted') continue;
    if (tx.type === 'Receipt') received += tx.quantity;
    else if (tx.type === 'Issue') issued += tx.quantity;
    else if (tx.type === 'Return') returned += tx.quantity;
    else if (tx.type === 'Adjustment') adjusted += tx.quantity;
  }

  const onHand = roundMoney(item.openingStock + received - issued + returned + adjusted);
  const stockValue = roundMoney(Math.max(0, onHand) * item.unitCost);
  const today = todayISO();
  const isExpired = Boolean(item.expiryDate && item.expiryDate < today);
  const daysToExpiry = item.expiryDate
    ? Math.ceil((new Date(item.expiryDate).getTime() - new Date(today).getTime()) / (1000 * 60 * 60 * 24))
    : 999;
  const isExpiringSoon = !isExpired && daysToExpiry >= 0 && daysToExpiry <= 30;

  let derivedStatus: FeedItemStatus = 'Available';
  if (item.archived) derivedStatus = 'Archived';
  else if (item.holdStatus === 'Held' || item.holdStatus === 'Rejected') derivedStatus = 'Held';
  else if (isExpired) derivedStatus = 'Expired';
  else if (onHand <= item.reorderPoint) derivedStatus = 'Low Stock';

  return { received, issued, returned, adjusted, onHand, stockValue, derivedStatus, isExpired, isExpiringSoon };
}

/**
 * Compute net feed issued (issued - returned) for a specific batch and its total cost from posted tx snapshots.
 */
export function computeBatchFeedUsage(batchId: string, transactions: FeedTransaction[]): {
  totalIssuedQty: number;
  totalReturnedQty: number;
  netIssuedQty: number;
  netFeedCost: number;
} {
  let totalIssuedQty = 0;
  let totalReturnedQty = 0;
  let netFeedCost = 0;

  for (const tx of transactions) {
    if (tx.batchId !== batchId || tx.status !== 'Posted') continue;
    if (tx.type === 'Issue') {
      totalIssuedQty += tx.quantity;
      netFeedCost += tx.quantity * tx.unitCostSnapshot;
    } else if (tx.type === 'Return') {
      totalReturnedQty += tx.quantity;
      netFeedCost -= tx.quantity * tx.unitCostSnapshot;
    }
  }

  return {
    totalIssuedQty: roundMoney(totalIssuedQty),
    totalReturnedQty: roundMoney(totalReturnedQty),
    netIssuedQty: roundMoney(Math.max(0, totalIssuedQty - totalReturnedQty)),
    netFeedCost: roundMoney(Math.max(0, netFeedCost)),
  };
}

/**
 * Compute issued vs returned for a specific item and batch to prevent over-returning feed.
 */
export function computeReturnableFeedQty(itemId: string, batchId: string, transactions: FeedTransaction[]): number {
  let issued = 0;
  let returned = 0;
  for (const tx of transactions) {
    if (tx.itemId !== itemId || tx.batchId !== batchId || tx.status !== 'Posted') continue;
    if (tx.type === 'Issue') issued += tx.quantity;
    if (tx.type === 'Return') returned += tx.quantity;
  }
  return roundMoney(Math.max(0, issued - returned));
}

/**
 * Compute harvest lot allocation from active sales (non-Voided, non-Reversed) and restocked returns.
 */
export function computeHarvestLotAllocation(lot: HarvestLot, sales: SaleInvoice[]): {
  soldWeight: number;
  returnedRestockedWeight: number;
  allocatedWeight: number;
  availableWeight: number;
  isSellable: boolean;
} {
  let soldWeight = 0;
  let returnedRestockedWeight = 0;

  for (const sale of sales) {
    if (sale.harvestLotId !== lot.id || sale.archived) continue;
    if (sale.status === 'Voided' || sale.status === 'Reversed') continue;
    soldWeight += sale.weight;
    for (const ret of sale.returns) {
      if (ret.restockToLot) {
        returnedRestockedWeight += ret.weight;
      }
    }
  }

  const allocatedWeight = roundMoney(Math.max(0, soldWeight - returnedRestockedWeight));
  const isSellable = !lot.archived && lot.disposition === 'Accepted';
  const availableWeight = isSellable ? roundMoney(Math.max(0, lot.recordedWeight - allocatedWeight)) : 0;

  return { soldWeight: roundMoney(soldWeight), returnedRestockedWeight: roundMoney(returnedRestockedWeight), allocatedWeight, availableWeight, isSellable };
}

/**
 * Compute derived financial totals for a single SaleInvoice.
 */
export function computeSaleTotals(sale: SaleInvoice): {
  totalPaid: number;
  totalReturnedAmount: number;
  totalReturnedWeight: number;
  effectiveNet: number;
  balanceDue: number;
  derivedStatus: SaleStatus;
} {
  const totalPaid = roundMoney(sale.payments.reduce((acc, p) => acc + p.amount, 0));
  const totalReturnedAmount = roundMoney(sale.returns.reduce((acc, r) => acc + r.amount, 0));
  const totalReturnedWeight = roundMoney(sale.returns.reduce((acc, r) => acc + r.weight, 0));
  const effectiveNet = roundMoney(Math.max(0, sale.netAmount - totalReturnedAmount));
  const balanceDue = roundMoney(Math.max(0, effectiveNet - totalPaid));

  let derivedStatus: SaleStatus = sale.status;
  if (sale.status !== 'Draft' && sale.status !== 'Voided' && sale.status !== 'Reversed') {
    if (totalPaid >= effectiveNet && effectiveNet >= 0) {
      derivedStatus = 'Paid';
    } else if (totalPaid > 0 && totalPaid < effectiveNet) {
      derivedStatus = 'Partially Paid';
    } else {
      derivedStatus = 'Posted';
    }
  }

  return { totalPaid, totalReturnedAmount, totalReturnedWeight, effectiveNet, balanceDue, derivedStatus };
}

/**
 * Compute full batch reconciliation: stocking vs harvest counts, feed cost, other expenses, sales revenue, returns, and batch margin.
 */
export function computeBatchReconciliation(batch: CultureBatch, state: AppDataState): {
  totalHarvestWeight: number;
  acceptedHarvestWeight: number;
  heldHarvestWeight: number;
  rejectedHarvestWeight: number;
  totalHarvestCount: number;
  countVariance: number;
  countExceedsStocking: boolean;
  feedIssuedQty: number;
  feedReturnedQty: number;
  netFeedQty: number;
  feedCost: number;
  otherExpenses: number;
  totalCost: number;
  grossSalesRevenue: number;
  salesReturns: number;
  netRevenue: number;
  totalPaidReceived: number;
  margin: number;
  marginPercent: number;
} {
  const batchHarvests = state.harvests.filter((h) => h.batchId === batch.id && !h.archived);
  const totalHarvestWeight = roundMoney(batchHarvests.reduce((s, h) => s + h.recordedWeight, 0));
  const acceptedHarvestWeight = roundMoney(batchHarvests.filter((h) => h.disposition === 'Accepted').reduce((s, h) => s + h.recordedWeight, 0));
  const heldHarvestWeight = roundMoney(batchHarvests.filter((h) => h.disposition === 'Held').reduce((s, h) => s + h.recordedWeight, 0));
  const rejectedHarvestWeight = roundMoney(batchHarvests.filter((h) => h.disposition === 'Rejected').reduce((s, h) => s + h.recordedWeight, 0));
  const totalHarvestCount = batchHarvests.reduce((s, h) => s + h.quantityCount, 0);
  const countVariance = batch.stockingQty - totalHarvestCount;
  const countExceedsStocking = totalHarvestCount > batch.stockingQty;

  const feedUsage = computeBatchFeedUsage(batch.id, state.feedTransactions);
  const otherExpenses = roundMoney(
    state.batchExpenses
      .filter((e) => e.batchId === batch.id && e.status === 'Posted')
      .reduce((s, e) => s + e.amount, 0)
  );
  const totalCost = roundMoney(feedUsage.netFeedCost + otherExpenses);

  const batchSales = state.sales.filter(
    (s) => s.batchId === batch.id && !s.archived && s.status !== 'Voided' && s.status !== 'Reversed' && s.status !== 'Draft'
  );
  const grossSalesRevenue = roundMoney(batchSales.reduce((s, inv) => s + inv.netAmount, 0));
  const salesReturns = roundMoney(batchSales.reduce((s, inv) => s + inv.returns.reduce((rs, r) => rs + r.amount, 0), 0));
  const netRevenue = roundMoney(Math.max(0, grossSalesRevenue - salesReturns));
  const totalPaidReceived = roundMoney(batchSales.reduce((s, inv) => s + inv.payments.reduce((ps, p) => ps + p.amount, 0), 0));
  const margin = roundMoney(netRevenue - totalCost);
  const marginPercent = netRevenue > 0 ? roundMoney((margin / netRevenue) * 100) : 0;

  return {
    totalHarvestWeight,
    acceptedHarvestWeight,
    heldHarvestWeight,
    rejectedHarvestWeight,
    totalHarvestCount,
    countVariance,
    countExceedsStocking,
    feedIssuedQty: feedUsage.totalIssuedQty,
    feedReturnedQty: feedUsage.totalReturnedQty,
    netFeedQty: feedUsage.netIssuedQty,
    feedCost: feedUsage.netFeedCost,
    otherExpenses,
    totalCost,
    grossSalesRevenue,
    salesReturns,
    netRevenue,
    totalPaidReceived,
    margin,
    marginPercent,
  };
}

/**
 * Helper to check active batches on a pond.
 */
export function getActiveBatchesForPond(pondId: string, batches: CultureBatch[], excludeBatchId?: string): CultureBatch[] {
  return batches.filter(
    (b) =>
      b.pondId === pondId &&
      !b.archived &&
      b.id !== excludeBatchId &&
      (b.status === 'Active' || b.status === 'Partially Harvested')
  );
}
