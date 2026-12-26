import { z } from 'zod';
import { SCHEMA_VERSION } from '../types/domain';

export const pondSchema = z.object({
  farmId: z.string().min(1, 'Select a farm site'),
  pondCode: z.string().trim().min(2, 'Pond ID is required (min 2 chars)').max(30),
  area: z.number().positive('Area must be greater than 0'),
  areaUnit: z.string().min(1, 'Select area unit'),
  capacityLabel: z.number().nonnegative('Capacity cannot be negative'),
  capacityUnit: z.string().min(1, 'Capacity unit is required'),
  speciesCategory: z.string().min(1, 'Select a species category'),
  status: z.enum(['Active', 'Fallow', 'Maintenance', 'Archived']),
  locationNote: z.string().trim().max(300).optional(),
  supervisorId: z.string().min(1, 'Assign a supervisor'),
});

export const batchSchema = z
  .object({
    batchCode: z.string().trim().min(2, 'Batch code is required').max(40),
    pondId: z.string().min(1, 'Select a pond'),
    subdivisionLabel: z.string().trim().max(60).optional(),
    speciesLabel: z.string().min(1, 'Select a species label'),
    stockingDate: z.string().min(1, 'Stocking date is required'),
    stockingQty: z.number().positive('Stocking quantity must be greater than 0'),
    stockingUnit: z.string().min(1, 'Stocking unit is required'),
    supplierId: z.string().min(1, 'Select a supplier'),
    targetHarvestDate: z.string().min(1, 'Target harvest date is required'),
    supervisorId: z.string().min(1, 'Assign a supervisor'),
    status: z.enum(['Planned', 'Active', 'Partially Harvested', 'Harvested', 'Closed', 'Cancelled']),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.targetHarvestDate >= d.stockingDate, {
    message: 'Target harvest date cannot be earlier than stocking date',
    path: ['targetHarvestDate'],
  });

export const feedItemSchema = z.object({
  sku: z.string().trim().min(2, 'SKU is required').max(40),
  name: z.string().trim().min(2, 'Item name is required').max(100),
  category: z.string().min(1, 'Select a category'),
  unit: z.string().min(1, 'Select a unit'),
  supplierId: z.string().min(1, 'Select a supplier'),
  supplierLot: z.string().trim().min(1, 'Supplier lot is required').max(60),
  openingStock: z.number().nonnegative('Opening stock cannot be negative'),
  reorderPoint: z.number().nonnegative('Reorder point cannot be negative'),
  unitCost: z.number().nonnegative('Unit cost cannot be negative'),
  expiryDate: z.string().min(1, 'Expiry date is required'),
  holdStatus: z.enum(['Open', 'Held', 'Rejected']),
  notes: z.string().trim().max(400).optional(),
});

export const feedTxSchema = z.object({
  itemId: z.string().min(1, 'Select an inventory item'),
  type: z.enum(['Receipt', 'Issue', 'Return', 'Adjustment']),
  txDate: z.string().min(1, 'Transaction date is required'),
  quantity: z.number().refine((v) => v !== 0, 'Quantity cannot be zero'),
  batchId: z.string().optional(),
  supplierLot: z.string().trim().max(60).optional(),
  reasonNote: z.string().trim().min(2, 'Provide a brief note/reason').max(300),
});

export const observationSchema = z.object({
  pondId: z.string().min(1, 'Select a pond'),
  batchId: z.string().min(1, 'Select a culture batch'),
  observedAt: z.string().min(1, 'Date and time required'),
  growthMetricLabel: z.string().trim().min(1, 'Metric label is required'),
  growthValue: z.number().nonnegative('Value cannot be negative'),
  growthUnit: z.string().trim().min(1, 'Unit is required'),
  observationNote: z.string().trim().min(2, 'Enter an observation note').max(500),
  manualFlag: z.boolean().optional(),
  exceptionSummary: z.string().trim().max(300).optional(),
});

export const harvestSchema = z.object({
  lotCode: z.string().trim().min(2, 'Lot code is required').max(40),
  batchId: z.string().min(1, 'Select a batch'),
  harvestDate: z.string().min(1, 'Harvest date is required'),
  productCategory: z.string().min(1, 'Select product category'),
  grade: z.string().min(1, 'Select grade'),
  recordedWeight: z.number().positive('Weight must be greater than 0'),
  weightUnit: z.string().min(1, 'Weight unit is required'),
  quantityCount: z.number().int().nonnegative('Count cannot be negative'),
  disposition: z.enum(['Accepted', 'Held', 'Rejected', 'Reworked']),
  acceptedRejectedNote: z.string().trim().max(400).optional(),
  countReconciliationNote: z.string().trim().max(400).optional(),
});

export const saleSchema = z.object({
  invoiceNo: z.string().trim().min(2, 'Invoice number is required').max(40),
  saleDate: z.string().min(1, 'Sale date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  buyerId: z.string().min(1, 'Select a buyer'),
  harvestLotId: z.string().min(1, 'Select a harvest lot'),
  weight: z.number().positive('Weight must be greater than 0'),
  rate: z.number().nonnegative('Rate cannot be negative'),
  discountAmount: z.number().nonnegative('Discount cannot be negative'),
  notes: z.string().trim().max(400).optional(),
});

export const backupDataSchema = z.object({
  schemaVersion: z.number().int().min(1).max(SCHEMA_VERSION),
  farms: z.array(z.object({ id: z.string(), code: z.string(), name: z.string() }).passthrough()),
  staff: z.array(z.object({ id: z.string(), name: z.string(), role: z.string() }).passthrough()),
  suppliers: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  buyers: z.array(z.object({ id: z.string(), alias: z.string() }).passthrough()),
  dictionaries: z.array(z.object({ id: z.string(), category: z.string(), label: z.string() }).passthrough()),
  waterParams: z.array(z.object({ id: z.string(), key: z.string(), label: z.string() }).passthrough()),
  ponds: z.array(z.object({ id: z.string(), refId: z.string(), pondCode: z.string(), farmId: z.string() }).passthrough()),
  batches: z.array(z.object({ id: z.string(), refId: z.string(), batchCode: z.string(), pondId: z.string() }).passthrough()),
  feedItems: z.array(z.object({ id: z.string(), refId: z.string(), sku: z.string() }).passthrough()),
  feedTransactions: z.array(z.object({ id: z.string(), refId: z.string(), itemId: z.string() }).passthrough()),
  observations: z.array(z.object({ id: z.string(), refId: z.string(), pondId: z.string(), batchId: z.string() }).passthrough()),
  harvests: z.array(z.object({ id: z.string(), refId: z.string(), lotCode: z.string(), batchId: z.string() }).passthrough()),
  sales: z.array(z.object({ id: z.string(), refId: z.string(), invoiceNo: z.string(), harvestLotId: z.string() }).passthrough()),
  batchExpenses: z.array(z.object({ id: z.string(), refId: z.string(), batchId: z.string() }).passthrough()),
  auditLog: z.array(z.object({ id: z.string(), timestamp: z.string() }).passthrough()),
  settings: z.object({ businessProfile: z.object({ productName: z.string() }).passthrough() }).passthrough(),
});

/**
 * Verify referential integrity on imported backup JSON so missing links are caught before restoring.
 */
export function validateBackupIntegrity(raw: unknown): { ok: boolean; errors: string[] } {
  const parsed = backupDataSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    };
  }
  const data = parsed.data;
  const errors: string[] = [];

  const farmIds = new Set(data.farms.map((f) => f.id));
  const pondIds = new Set(data.ponds.map((p) => p.id));
  const batchIds = new Set(data.batches.map((b) => b.id));
  const itemIds = new Set(data.feedItems.map((i) => i.id));
  const harvestIds = new Set(data.harvests.map((h) => h.id));
  const buyerIds = new Set(data.buyers.map((b) => b.id));

  for (const p of data.ponds) {
    if (!farmIds.has(p.farmId)) errors.push(`Pond ${p.refId} references missing farmId "${p.farmId}"`);
  }
  for (const b of data.batches) {
    if (!pondIds.has(b.pondId)) errors.push(`Batch ${b.refId} references missing pondId "${b.pondId}"`);
  }
  for (const tx of data.feedTransactions) {
    if (!itemIds.has(tx.itemId)) errors.push(`Feed transaction ${tx.refId} references missing itemId "${tx.itemId}"`);
  }
  for (const o of data.observations) {
    if (!pondIds.has(o.pondId)) errors.push(`Observation ${o.refId} references missing pondId "${o.pondId}"`);
    if (!batchIds.has(o.batchId)) errors.push(`Observation ${o.refId} references missing batchId "${o.batchId}"`);
  }
  for (const h of data.harvests) {
    if (!batchIds.has(h.batchId)) errors.push(`Harvest ${h.refId} references missing batchId "${h.batchId}"`);
  }
  for (const s of data.sales) {
    if (!harvestIds.has(s.harvestLotId)) errors.push(`Sale ${s.refId} references missing harvestLotId "${s.harvestLotId}"`);
    if (!buyerIds.has(String((s as Record<string, unknown>).buyerId))) {
      errors.push(`Sale ${s.refId} references missing buyerId "${String((s as Record<string, unknown>).buyerId)}"`);
    }
  }
  for (const e of data.batchExpenses) {
    if (!batchIds.has(e.batchId)) errors.push(`Batch expense ${e.refId} references missing batchId "${e.batchId}"`);
  }

  return { ok: errors.length === 0, errors };
}
