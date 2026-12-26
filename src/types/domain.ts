export type UserRole =
  | 'farm_owner'
  | 'pond_supervisor'
  | 'stock_clerk'
  | 'field_recorder'
  | 'sales_user';

export interface RoleDefinition {
  id: UserRole;
  label: string;
  description: string;
  permissions: {
    ponds: { read: boolean; create: boolean; update: boolean; archive: boolean };
    batches: { read: boolean; create: boolean; update: boolean; approve: boolean; archive: boolean };
    inventory: { read: boolean; create: boolean; update: boolean; issue: boolean; adjust: boolean; archive: boolean };
    observations: { read: boolean; create: boolean; update: boolean; review: boolean; archive: boolean };
    harvests: { read: boolean; create: boolean; update: boolean; grade: boolean; archive: boolean };
    sales: { read: boolean; create: boolean; update: boolean; post: boolean; reverse: boolean; archive: boolean };
    reports: { read: boolean; export: boolean };
    settings: { read: boolean; update: boolean; backup: boolean; reset: boolean };
  };
}

export interface StaffMember {
  id: string;
  name: string;
  role: UserRole;
  designation: string;
  farmId: string;
  phoneLabel: string;
  active: boolean;
}

export interface FarmSite {
  id: string;
  code: string;
  name: string;
  locationLabel: string; // e.g., Nagapattinam, Tamil Nadu (fictional label)
  totalPondsNote?: string;
  active: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  category: 'Seed / Hatchery' | 'Feed & Supplies' | 'General';
  locationLabel: string;
  contactLabel: string;
  active: boolean;
}

export interface Buyer {
  id: string;
  code: string;
  alias: string;
  locationLabel: string;
  contactLabel: string;
  creditTermsDays: number;
  active: boolean;
}

export interface WaterParameterConfig {
  id: string;
  key: string;
  label: string;
  unit: string;
  minThreshold?: number;
  maxThreshold?: number;
  active: boolean;
}

export interface DictionaryItem {
  id: string;
  category: 'species' | 'grade' | 'areaUnit' | 'stockUnit' | 'feedCategory' | 'productCategory';
  label: string;
  code?: string;
  active: boolean;
}

export interface NumberingFormat {
  pondPrefix: string;
  batchPrefix: string;
  itemPrefix: string;
  txPrefix: string;
  observationPrefix: string;
  harvestPrefix: string;
  salePrefix: string;
  expensePrefix: string;
}

export interface BusinessProfile {
  productName: string; // "LEO AquaFarm"
  companyName: string; // "Legendary One"
  farmOrgName: string;
  tagline: string;
  website: string;
  logoUrl: string;
  addressLabel: string;
  phoneLabel: string;
  emailLabel: string;
  taxLabel?: string; // Demonstration label only
  invoiceFooterNote: string;
  currency: 'INR' | 'USD';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  entityType: 'pond' | 'batch' | 'feed_item' | 'feed_tx' | 'observation' | 'harvest' | 'sale' | 'expense' | 'settings' | 'system';
  entityId: string;
  entityRef: string;
  action: 'created' | 'updated' | 'status_changed' | 'approved' | 'rejected' | 'archived' | 'restored' | 'posted' | 'reversed' | 'imported' | 'reset';
  summary: string;
}

export interface RevisionRecord {
  id: string;
  timestamp: string;
  actorName: string;
  note: string;
}

export type PondStatus = 'Active' | 'Fallow' | 'Maintenance' | 'Archived';

export interface Pond {
  id: string;
  refId: string;
  farmId: string;
  pondCode: string; // Unique within farm
  area: number;
  areaUnit: string;
  capacityLabel: number;
  capacityUnit: string;
  speciesCategory: string;
  status: PondStatus;
  locationNote: string;
  supervisorId: string;
  revisions: RevisionRecord[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BatchStatus = 'Planned' | 'Active' | 'Partially Harvested' | 'Harvested' | 'Closed' | 'Cancelled';

export interface CultureBatch {
  id: string;
  refId: string;
  batchCode: string; // Unique
  pondId: string;
  subdivisionLabel?: string; // Required only if pond already has another active batch
  speciesLabel: string;
  stockingDate: string; // yyyy-MM-dd
  stockingQty: number;
  stockingUnit: string; // e.g., PL / Fingerlings / Count
  supplierId: string;
  targetHarvestDate: string; // yyyy-MM-dd
  supervisorId: string;
  status: BatchStatus;
  notes?: string;
  approvedBy?: string;
  approvedAt?: string;
  revisions: RevisionRecord[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FeedItemStatus = 'Available' | 'Low Stock' | 'Held' | 'Expired' | 'Archived';

export interface FeedItem {
  id: string;
  refId: string;
  sku: string; // Unique
  name: string;
  category: string;
  unit: string; // kg, bags, litres, units
  supplierId: string;
  supplierLot: string;
  openingStock: number;
  reorderPoint: number;
  unitCost: number; // INR
  expiryDate: string; // yyyy-MM-dd
  holdStatus: 'Open' | 'Held' | 'Rejected';
  notes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FeedTxType = 'Receipt' | 'Issue' | 'Return' | 'Adjustment';

export interface FeedTransaction {
  id: string;
  refId: string;
  itemId: string;
  type: FeedTxType;
  txDate: string; // yyyy-MM-dd
  quantity: number; // Always positive for Receipt/Issue/Return; signed for Adjustment
  unitCostSnapshot: number; // INR per unit at transaction time
  batchId?: string; // Linked for Issue / Return
  pondId?: string; // Optional derived/linked pond
  supplierLot?: string;
  reasonNote: string;
  recordedBy: string;
  status: 'Posted' | 'Reversed';
  reversedByTxId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ObservationReading {
  paramKey: string;
  label: string;
  value: number;
  unit: string;
  minThreshold?: number;
  maxThreshold?: number;
  breached: boolean;
}

export type ObservationReviewStatus = 'Pending Review' | 'Approved' | 'Rejected';

export interface ObservationLog {
  id: string;
  refId: string;
  pondId: string;
  batchId: string;
  observedAt: string; // ISO datetime local string yyyy-MM-ddTHH:mm
  growthMetricLabel: string; // e.g., Avg Body Weight (g) or Sample Count
  growthValue: number;
  growthUnit: string;
  readings: ObservationReading[];
  observationNote: string;
  exceptionFlag: 'None' | 'Threshold Exceeded' | 'Manual Flag';
  exceptionSummary?: string;
  reviewStatus: ObservationReviewStatus;
  reviewerId?: string;
  reviewedAt?: string;
  reviewNote?: string;
  recordedBy: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type HarvestDisposition = 'Accepted' | 'Held' | 'Rejected' | 'Reworked';

export interface HarvestLot {
  id: string;
  refId: string;
  lotCode: string; // Unique
  batchId: string;
  pondId: string;
  harvestDate: string; // yyyy-MM-dd
  productCategory: string;
  grade: string;
  recordedWeight: number;
  weightUnit: string; // kg
  quantityCount: number; // pieces / count label
  disposition: HarvestDisposition;
  acceptedRejectedNote: string;
  countReconciliationNote?: string;
  recordedBy: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SaleStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Voided' | 'Reversed';

export interface SalePayment {
  id: string;
  date: string;
  amount: number;
  methodLabel: string; // Demo label only (e.g., Bank Transfer Label, Cash Label)
  referenceNote: string;
  recordedBy: string;
}

export interface SaleReturn {
  id: string;
  date: string;
  weight: number;
  amount: number;
  reasonNote: string;
  restockToLot: boolean; // If false, recorded as non-sellable return
  recordedBy: string;
}

export interface SaleInvoice {
  id: string;
  refId: string;
  invoiceNo: string; // Unique
  saleDate: string; // yyyy-MM-dd
  dueDate: string;
  buyerId: string;
  harvestLotId: string;
  batchId: string;
  weight: number;
  weightUnit: string;
  rate: number; // INR per unit snapshot
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  status: SaleStatus;
  payments: SalePayment[];
  returns: SaleReturn[];
  notes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BatchExpense {
  id: string;
  refId: string;
  batchId: string;
  expenseDate: string;
  category: 'Seed / Stocking' | 'Labor Label' | 'Power / Fuel Label' | 'Transport Label' | 'Packaging Label' | 'Other Expense';
  description: string;
  amount: number; // INR
  recordedBy: string;
  status: 'Posted' | 'Reversed';
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  businessProfile: BusinessProfile;
  numbering: NumberingFormat;
  requireSubdivisionForMultiBatch: boolean;
  requireObservationReviewOnException: boolean;
  warnHarvestExceedsStockingCount: boolean;
  lowStockAlertDaysToExpiry: number;
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeUserName: string;
}

export interface AppDataState {
  schemaVersion: number;
  farms: FarmSite[];
  staff: StaffMember[];
  suppliers: Supplier[];
  buyers: Buyer[];
  dictionaries: DictionaryItem[];
  waterParams: WaterParameterConfig[];
  ponds: Pond[];
  batches: CultureBatch[];
  feedItems: FeedItem[];
  feedTransactions: FeedTransaction[];
  observations: ObservationLog[];
  harvests: HarvestLot[];
  sales: SaleInvoice[];
  batchExpenses: BatchExpense[];
  auditLog: AuditEntry[];
  settings: AppSettings;
}

export const SCHEMA_VERSION = 1;
