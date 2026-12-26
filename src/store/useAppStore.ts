import { create } from 'zustand';
import type {
  AppDataState,
  AppSettings,
  AuditEntry,
  BatchExpense,
  BatchStatus,
  Buyer,
  CultureBatch,
  DictionaryItem,
  FarmSite,
  FeedItem,
  FeedTransaction,
  HarvestDisposition,
  HarvestLot,
  ObservationLog,
  Pond,
  SaleInvoice,
  SalePayment,
  SaleReturn,
  StaffMember,
  Supplier,
  UserRole,
  WaterParameterConfig,
} from '../types/domain';
import { createSeedData } from '../data/seed';
import { generateId, generateRefId, roundMoney } from '../lib/format';
import {
  computeFeedStock,
  computeHarvestLotAllocation,
  computeReturnableFeedQty,
  computeSaleTotals,
  getActiveBatchesForPond,
} from '../lib/selectors';
import { validateBackupIntegrity } from '../lib/validation';
import { ROLE_DEFINITIONS } from '../lib/roles';

const STORAGE_KEY = 'leo_aquafarm_state_v1';

export interface ActionResult<T = string> {
  ok: boolean;
  error?: string;
  warning?: string;
  data?: T;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

function loadInitialState(): AppDataState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    const check = validateBackupIntegrity(parsed);
    if (check.ok) {
      return parsed as AppDataState;
    }
  } catch {
    // Fallback to seed if storage is corrupted
  }
  const seed = createSeedData();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Ignore storage quota errors
  }
  return seed;
}

function persistState(state: AppDataState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in demo
  }
}

function makeAudit(
  state: AppDataState,
  entityType: AuditEntry['entityType'],
  entityId: string,
  entityRef: string,
  action: AuditEntry['action'],
  summary: string
): AuditEntry {
  return {
    id: generateId('aud'),
    timestamp: new Date().toISOString(),
    actorName: state.settings.activeUserName,
    actorRole: state.settings.activeRole,
    entityType,
    entityId,
    entityRef,
    action,
    summary,
  };
}

interface AppStore {
  data: AppDataState;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Role & Theme
  switchRole: (role: UserRole) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateBusinessProfile: (patch: Partial<AppSettings['businessProfile']>) => void;
  updateNumbering: (patch: Partial<AppSettings['numbering']>) => void;

  // Dictionaries & Master Entities
  addFarm: (farm: Omit<FarmSite, 'id'>) => ActionResult;
  updateFarm: (id: string, patch: Partial<FarmSite>) => ActionResult;
  addStaff: (member: Omit<StaffMember, 'id'>) => ActionResult;
  addSupplier: (sup: Omit<Supplier, 'id'>) => ActionResult;
  addBuyer: (buyer: Omit<Buyer, 'id'>) => ActionResult;
  addDictionaryItem: (item: Omit<DictionaryItem, 'id'>) => ActionResult;
  toggleDictionaryItem: (id: string) => void;
  updateWaterParam: (id: string, patch: Partial<WaterParameterConfig>) => void;
  addWaterParam: (wp: Omit<WaterParameterConfig, 'id'>) => ActionResult;

  // 01 Ponds
  createPond: (input: Omit<Pond, 'id' | 'refId' | 'revisions' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updatePond: (id: string, patch: Partial<Pond>, revisionNote?: string) => ActionResult;
  archivePond: (id: string) => ActionResult;
  restorePond: (id: string) => ActionResult;

  // 02 Culture Batches
  createBatch: (input: Omit<CultureBatch, 'id' | 'refId' | 'revisions' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateBatch: (id: string, patch: Partial<CultureBatch>, revisionNote?: string) => ActionResult;
  transitionBatchStatus: (id: string, status: BatchStatus, note?: string) => ActionResult;
  archiveBatch: (id: string) => ActionResult;
  restoreBatch: (id: string) => ActionResult;

  // 03 Feed & Supplies
  createFeedItem: (input: Omit<FeedItem, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateFeedItem: (id: string, patch: Partial<FeedItem>) => ActionResult;
  archiveFeedItem: (id: string) => ActionResult;
  restoreFeedItem: (id: string) => ActionResult;
  postFeedTransaction: (input: {
    itemId: string;
    type: FeedTransaction['type'];
    txDate: string;
    quantity: number;
    batchId?: string;
    supplierLot?: string;
    reasonNote: string;
  }) => ActionResult;
  reverseFeedTransaction: (txId: string, reason: string) => ActionResult;

  // 04 Observations
  createObservation: (input: Omit<ObservationLog, 'id' | 'refId' | 'reviewStatus' | 'recordedBy' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  reviewObservation: (id: string, decision: 'Approved' | 'Rejected', reviewNote?: string) => ActionResult;
  archiveObservation: (id: string) => ActionResult;
  restoreObservation: (id: string) => ActionResult;

  // 05 Harvests
  createHarvest: (input: Omit<HarvestLot, 'id' | 'refId' | 'pondId' | 'recordedBy' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateHarvestDisposition: (id: string, disposition: HarvestDisposition, note: string) => ActionResult;
  archiveHarvest: (id: string) => ActionResult;
  restoreHarvest: (id: string) => ActionResult;

  // 06 Sales & Batch Costs
  createSale: (input: {
    invoiceNo: string;
    saleDate: string;
    dueDate: string;
    buyerId: string;
    harvestLotId: string;
    weight: number;
    rate: number;
    discountAmount: number;
    notes?: string;
    postImmediately?: boolean;
  }) => ActionResult;
  postSale: (id: string) => ActionResult;
  recordSalePayment: (saleId: string, payment: Omit<SalePayment, 'id' | 'recordedBy'>) => ActionResult;
  recordSaleReturn: (saleId: string, ret: Omit<SaleReturn, 'id' | 'recordedBy'>) => ActionResult;
  reverseSale: (saleId: string, reason: string) => ActionResult;
  addBatchExpense: (input: Omit<BatchExpense, 'id' | 'refId' | 'recordedBy' | 'status' | 'createdAt' | 'updatedAt'>) => ActionResult;
  reverseBatchExpense: (id: string) => ActionResult;

  // Data Management
  restoreFromBackup: (raw: unknown) => ActionResult<null>;
  resetDemoData: () => void;
}

export const useAppStore = create<AppStore>((set, get) => {
  const initialData = loadInitialState();

  const commit = (updater: (prev: AppDataState) => AppDataState) => {
    set((state) => {
      const next = updater(state.data);
      persistState(next);
      return { data: next };
    });
  };

  return {
    data: initialData,
    toasts: [],

    addToast: (toast) => {
      const id = generateId('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    },

    dismissToast: (id) => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    switchRole: (role) => {
      const roleDef = ROLE_DEFINITIONS[role];
      const staffMatch = get().data.staff.find((s) => s.role === role);
      commit((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          activeRole: role,
          activeUserName: staffMatch?.name || roleDef.label,
        },
        auditLog: [
          makeAudit(prev, 'system', role, role, 'status_changed', `Switched simulated demo role to ${roleDef.label}.`),
          ...prev.auditLog.slice(0, 199),
        ],
      }));
      get().addToast({ type: 'info', title: `Role switched: ${roleDef.label}`, description: 'Simulated frontend permissions updated.' });
    },

    toggleTheme: () => {
      commit((prev) => {
        const nextTheme = prev.settings.theme === 'dark' ? 'light' : 'dark';
        return { ...prev, settings: { ...prev.settings, theme: nextTheme } };
      });
    },

    updateSettings: (patch) => {
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
        auditLog: [makeAudit(prev, 'settings', 'settings', 'SETTINGS', 'updated', 'Updated operational settings.'), ...prev.auditLog.slice(0, 199)],
      }));
    },

    updateBusinessProfile: (patch) => {
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, businessProfile: { ...prev.settings.businessProfile, ...patch } },
        auditLog: [makeAudit(prev, 'settings', 'profile', 'PROFILE', 'updated', 'Updated business profile & branding settings.'), ...prev.auditLog.slice(0, 199)],
      }));
    },

    updateNumbering: (patch) => {
      commit((prev) => ({
        ...prev,
        settings: { ...prev.settings, numbering: { ...prev.settings.numbering, ...patch } },
      }));
    },

    addFarm: (farm) => {
      const prev = get().data;
      if (prev.farms.some((f) => f.code.toLowerCase() === farm.code.trim().toLowerCase())) {
        return { ok: false, error: `Farm code "${farm.code}" already exists.` };
      }
      const id = generateId('farm');
      commit((p) => ({
        ...p,
        farms: [...p.farms, { ...farm, id }],
        auditLog: [makeAudit(p, 'settings', id, farm.code, 'created', `Added farm site ${farm.name}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    updateFarm: (id, patch) => {
      commit((p) => ({ ...p, farms: p.farms.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
      return { ok: true, data: id };
    },

    addStaff: (member) => {
      const id = generateId('staff');
      commit((p) => ({ ...p, staff: [...p.staff, { ...member, id }] }));
      return { ok: true, data: id };
    },

    addSupplier: (sup) => {
      const id = generateId('sup');
      commit((p) => ({ ...p, suppliers: [...p.suppliers, { ...sup, id }] }));
      return { ok: true, data: id };
    },

    addBuyer: (buyer) => {
      const id = generateId('buy');
      commit((p) => ({ ...p, buyers: [...p.buyers, { ...buyer, id }] }));
      return { ok: true, data: id };
    },

    addDictionaryItem: (item) => {
      const prev = get().data;
      if (prev.dictionaries.some((d) => d.category === item.category && d.label.toLowerCase() === item.label.trim().toLowerCase())) {
        return { ok: false, error: `"${item.label}" already exists in ${item.category}.` };
      }
      const id = generateId('dic');
      commit((p) => ({ ...p, dictionaries: [...p.dictionaries, { ...item, id }] }));
      return { ok: true, data: id };
    },

    toggleDictionaryItem: (id) => {
      commit((p) => ({
        ...p,
        dictionaries: p.dictionaries.map((d) => (d.id === id ? { ...d, active: !d.active } : d)),
      }));
    },

    updateWaterParam: (id, patch) => {
      commit((p) => ({
        ...p,
        waterParams: p.waterParams.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }));
    },

    addWaterParam: (wp) => {
      const id = generateId('wp');
      commit((p) => ({ ...p, waterParams: [...p.waterParams, { ...wp, id }] }));
      return { ok: true, data: id };
    },

    // ---- 01. PONDS ----
    createPond: (input) => {
      const prev = get().data;
      const duplicate = prev.ponds.some(
        (p) => !p.archived && p.farmId === input.farmId && p.pondCode.toLowerCase() === input.pondCode.trim().toLowerCase()
      );
      if (duplicate) {
        return { ok: false, error: `Pond ID "${input.pondCode}" already exists in this farm site.` };
      }
      const id = generateId('pond');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.pondPrefix, prev.ponds.length, prev.ponds.map((p) => p.refId));
      const newPond: Pond = {
        ...input,
        id,
        refId,
        revisions: [{ id: generateId('rev'), timestamp: now, actorName: prev.settings.activeUserName, note: 'Initial pond record created.' }],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        ponds: [newPond, ...p.ponds],
        auditLog: [makeAudit(p, 'pond', id, refId, 'created', `Registered pond ${newPond.pondCode} (${newPond.area} ${newPond.areaUnit}).`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    updatePond: (id, patch, revisionNote) => {
      const prev = get().data;
      const existing = prev.ponds.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Pond not found.' };
      const targetFarm = patch.farmId ?? existing.farmId;
      const targetCode = (patch.pondCode ?? existing.pondCode).trim();
      const duplicate = prev.ponds.some(
        (p) => p.id !== id && !p.archived && p.farmId === targetFarm && p.pondCode.toLowerCase() === targetCode.toLowerCase()
      );
      if (duplicate) {
        return { ok: false, error: `Another pond already uses ID "${targetCode}" in this farm.` };
      }
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        ponds: p.ponds.map((pond) =>
          pond.id === id
            ? {
                ...pond,
                ...patch,
                updatedAt: now,
                revisions: [
                  { id: generateId('rev'), timestamp: now, actorName: p.settings.activeUserName, note: revisionNote || 'Pond profile updated.' },
                  ...pond.revisions,
                ],
              }
            : pond
        ),
        auditLog: [makeAudit(p, 'pond', id, existing.refId, 'updated', `Updated pond ${targetCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    archivePond: (id) => {
      const prev = get().data;
      const pond = prev.ponds.find((p) => p.id === id);
      if (!pond) return { ok: false, error: 'Pond not found.' };
      const activeBatches = getActiveBatchesForPond(id, prev.batches);
      if (activeBatches.length > 0) {
        return { ok: false, error: `Cannot archive pond ${pond.pondCode}: ${activeBatches.length} active batch(es) linked.` };
      }
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        ponds: p.ponds.map((x) => (x.id === id ? { ...x, archived: true, status: 'Archived', updatedAt: now } : x)),
        auditLog: [makeAudit(p, 'pond', id, pond.refId, 'archived', `Archived pond ${pond.pondCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    restorePond: (id) => {
      const prev = get().data;
      const pond = prev.ponds.find((p) => p.id === id);
      if (!pond) return { ok: false, error: 'Pond not found.' };
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        ponds: p.ponds.map((x) => (x.id === id ? { ...x, archived: false, status: 'Fallow', updatedAt: now } : x)),
        auditLog: [makeAudit(p, 'pond', id, pond.refId, 'restored', `Restored pond ${pond.pondCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    // ---- 02. CULTURE BATCHES ----
    createBatch: (input) => {
      const prev = get().data;
      if (prev.batches.some((b) => b.batchCode.toLowerCase() === input.batchCode.trim().toLowerCase())) {
        return { ok: false, error: `Batch code "${input.batchCode}" already exists.` };
      }
      const pond = prev.ponds.find((p) => p.id === input.pondId);
      if (!pond || pond.archived) {
        return { ok: false, error: 'Selected pond is missing or archived.' };
      }
      // Enforce rule: one active batch per pond unless valid subdivision label is defined
      if (input.status === 'Active' || input.status === 'Partially Harvested') {
        const activeOnPond = getActiveBatchesForPond(input.pondId, prev.batches);
        if (activeOnPond.length > 0 && prev.settings.requireSubdivisionForMultiBatch && !input.subdivisionLabel?.trim()) {
          return {
            ok: false,
            error: `Pond ${pond.pondCode} already has active batch "${activeOnPond[0].batchCode}". Enter a subdivision label (e.g., Bay B) to record another active batch on the same pond.`,
          };
        }
      }
      const id = generateId('bat');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.batchPrefix, prev.batches.length, prev.batches.map((b) => b.refId));
      const warning =
        pond.capacityLabel > 0 && input.stockingQty > pond.capacityLabel
          ? `Recorded stocking qty (${input.stockingQty}) exceeds pond capacity label (${pond.capacityLabel}).`
          : undefined;
      const newBatch: CultureBatch = {
        ...input,
        id,
        refId,
        revisions: [{ id: generateId('rev'), timestamp: now, actorName: prev.settings.activeUserName, note: 'Batch record created.' }],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        batches: [newBatch, ...p.batches],
        ponds:
          input.status === 'Active'
            ? p.ponds.map((pd) => (pd.id === pond.id && pd.status === 'Fallow' ? { ...pd, status: 'Active', updatedAt: now } : pd))
            : p.ponds,
        auditLog: [makeAudit(p, 'batch', id, refId, 'created', `Created culture batch ${newBatch.batchCode} on ${pond.pondCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id, warning };
    },

    updateBatch: (id, patch, revisionNote) => {
      const prev = get().data;
      const existing = prev.batches.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Batch not found.' };
      const targetCode = (patch.batchCode ?? existing.batchCode).trim();
      if (prev.batches.some((b) => b.id !== id && b.batchCode.toLowerCase() === targetCode.toLowerCase())) {
        return { ok: false, error: `Batch code "${targetCode}" already exists.` };
      }
      const nextStatus = patch.status ?? existing.status;
      const nextPondId = patch.pondId ?? existing.pondId;
      const nextSubdivision = patch.subdivisionLabel ?? existing.subdivisionLabel;
      if (nextStatus === 'Active' || nextStatus === 'Partially Harvested') {
        const activeOnPond = getActiveBatchesForPond(nextPondId, prev.batches, id);
        if (activeOnPond.length > 0 && prev.settings.requireSubdivisionForMultiBatch && !nextSubdivision?.trim()) {
          return {
            ok: false,
            error: `This pond already has active batch "${activeOnPond[0].batchCode}". Provide a subdivision label first.`,
          };
        }
      }
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        batches: p.batches.map((b) =>
          b.id === id
            ? {
                ...b,
                ...patch,
                updatedAt: now,
                revisions: [
                  { id: generateId('rev'), timestamp: now, actorName: p.settings.activeUserName, note: revisionNote || 'Batch updated.' },
                  ...b.revisions,
                ],
              }
            : b
        ),
        auditLog: [makeAudit(p, 'batch', id, existing.refId, 'updated', `Updated batch ${targetCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    transitionBatchStatus: (id, status, note) => {
      const prev = get().data;
      const existing = prev.batches.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Batch not found.' };
      if ((status === 'Active' || status === 'Partially Harvested') && prev.settings.requireSubdivisionForMultiBatch) {
        const activeOnPond = getActiveBatchesForPond(existing.pondId, prev.batches, id);
        if (activeOnPond.length > 0 && !existing.subdivisionLabel?.trim()) {
          return {
            ok: false,
            error: `Cannot activate: pond already has active batch "${activeOnPond[0].batchCode}" without a subdivision label.`,
          };
        }
      }
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        batches: p.batches.map((b) =>
          b.id === id
            ? {
                ...b,
                status,
                approvedBy: status === 'Active' ? p.settings.activeUserName : b.approvedBy,
                approvedAt: status === 'Active' ? now : b.approvedAt,
                updatedAt: now,
                revisions: [
                  { id: generateId('rev'), timestamp: now, actorName: p.settings.activeUserName, note: note || `Status changed to ${status}.` },
                  ...b.revisions,
                ],
              }
            : b
        ),
        auditLog: [makeAudit(p, 'batch', id, existing.refId, 'status_changed', `Batch ${existing.batchCode} moved to ${status}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    archiveBatch: (id) => {
      const prev = get().data;
      const existing = prev.batches.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Batch not found.' };
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        batches: p.batches.map((b) => (b.id === id ? { ...b, archived: true, updatedAt: now } : b)),
        auditLog: [makeAudit(p, 'batch', id, existing.refId, 'archived', `Archived batch ${existing.batchCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    restoreBatch: (id) => {
      const prev = get().data;
      const existing = prev.batches.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Batch not found.' };
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        batches: p.batches.map((b) => (b.id === id ? { ...b, archived: false, updatedAt: now } : b)),
        auditLog: [makeAudit(p, 'batch', id, existing.refId, 'restored', `Restored batch ${existing.batchCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    // ---- 03. FEED & SUPPLIES ----
    createFeedItem: (input) => {
      const prev = get().data;
      if (prev.feedItems.some((i) => i.sku.toLowerCase() === input.sku.trim().toLowerCase())) {
        return { ok: false, error: `SKU "${input.sku}" already exists.` };
      }
      const id = generateId('item');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.itemPrefix, prev.feedItems.length, prev.feedItems.map((i) => i.refId));
      const newItem: FeedItem = { ...input, id, refId, archived: false, createdAt: now, updatedAt: now };
      commit((p) => ({
        ...p,
        feedItems: [newItem, ...p.feedItems],
        auditLog: [makeAudit(p, 'feed_item', id, refId, 'created', `Added inventory item ${newItem.sku} — ${newItem.name}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    updateFeedItem: (id, patch) => {
      const prev = get().data;
      const existing = prev.feedItems.find((i) => i.id === id);
      if (!existing) return { ok: false, error: 'Item not found.' };
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        feedItems: p.feedItems.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: now } : i)),
        auditLog: [makeAudit(p, 'feed_item', id, existing.refId, 'updated', `Updated inventory item ${existing.sku}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    archiveFeedItem: (id) => {
      const prev = get().data;
      const existing = prev.feedItems.find((i) => i.id === id);
      if (!existing) return { ok: false, error: 'Item not found.' };
      commit((p) => ({
        ...p,
        feedItems: p.feedItems.map((i) => (i.id === id ? { ...i, archived: true, updatedAt: new Date().toISOString() } : i)),
        auditLog: [makeAudit(p, 'feed_item', id, existing.refId, 'archived', `Archived inventory item ${existing.sku}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    restoreFeedItem: (id) => {
      const prev = get().data;
      const existing = prev.feedItems.find((i) => i.id === id);
      if (!existing) return { ok: false, error: 'Item not found.' };
      commit((p) => ({
        ...p,
        feedItems: p.feedItems.map((i) => (i.id === id ? { ...i, archived: false, updatedAt: new Date().toISOString() } : i)),
        auditLog: [makeAudit(p, 'feed_item', id, existing.refId, 'restored', `Restored inventory item ${existing.sku}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    postFeedTransaction: (input) => {
      const prev = get().data;
      const item = prev.feedItems.find((i) => i.id === input.itemId);
      if (!item) return { ok: false, error: 'Feed/supply item not found.' };

      const stats = computeFeedStock(item, prev.feedTransactions);
      if (input.type !== 'Adjustment' && input.quantity <= 0) {
        return { ok: false, error: 'Quantity must be greater than zero.' };
      }

      if (input.type === 'Issue') {
        if (item.holdStatus === 'Held' || item.holdStatus === 'Rejected') {
          return { ok: false, error: `Item ${item.sku} is currently ${item.holdStatus} and cannot be issued.` };
        }
        if (!input.batchId) {
          return { ok: false, error: 'Select a target culture batch for feed issue.' };
        }
        if (input.quantity > stats.onHand) {
          return { ok: false, error: `Insufficient stock for ${item.sku}: available ${stats.onHand} ${item.unit}, requested ${input.quantity} ${item.unit}.` };
        }
      }

      if (input.type === 'Return') {
        if (!input.batchId) {
          return { ok: false, error: 'Select the culture batch returning this feed.' };
        }
        const returnable = computeReturnableFeedQty(item.id, input.batchId, prev.feedTransactions);
        if (input.quantity > returnable) {
          return {
            ok: false,
            error: `Cannot return ${input.quantity} ${item.unit}: only ${returnable} ${item.unit} issued and unreturned for this batch.`,
          };
        }
      }

      if (input.type === 'Adjustment' && stats.onHand + input.quantity < 0) {
        return { ok: false, error: `Adjustment would result in negative stock (${stats.onHand + input.quantity} ${item.unit}).` };
      }

      const batch = input.batchId ? prev.batches.find((b) => b.id === input.batchId) : undefined;
      const id = generateId('ftx');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.txPrefix, prev.feedTransactions.length, prev.feedTransactions.map((t) => t.refId));
      const newTx: FeedTransaction = {
        id,
        refId,
        itemId: item.id,
        type: input.type,
        txDate: input.txDate,
        quantity: roundMoney(input.quantity),
        unitCostSnapshot: item.unitCost,
        batchId: input.batchId || undefined,
        pondId: batch?.pondId,
        supplierLot: input.supplierLot || item.supplierLot,
        reasonNote: input.reasonNote,
        recordedBy: prev.settings.activeUserName,
        status: 'Posted',
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        feedTransactions: [newTx, ...p.feedTransactions],
        auditLog: [
          makeAudit(p, 'feed_tx', id, refId, 'posted', `${input.type} ${input.quantity} ${item.unit} of ${item.sku}${batch ? ` (${batch.batchCode})` : ''}.`),
          ...p.auditLog.slice(0, 199),
        ],
      }));
      return { ok: true, data: id };
    },

    reverseFeedTransaction: (txId, reason) => {
      const prev = get().data;
      const tx = prev.feedTransactions.find((t) => t.id === txId);
      if (!tx) return { ok: false, error: 'Transaction not found.' };
      if (tx.status === 'Reversed') return { ok: false, error: 'Transaction is already reversed.' };
      const item = prev.feedItems.find((i) => i.id === tx.itemId);
      if (!item) return { ok: false, error: 'Linked item not found.' };
      const stats = computeFeedStock(item, prev.feedTransactions);
      // Ensure reversing a Receipt or Return won't create negative stock
      if ((tx.type === 'Receipt' || tx.type === 'Return') && stats.onHand - tx.quantity < 0) {
        return { ok: false, error: `Cannot reverse ${tx.refId}: reversing would drop stock below zero.` };
      }
      if (tx.type === 'Adjustment' && tx.quantity > 0 && stats.onHand - tx.quantity < 0) {
        return { ok: false, error: `Cannot reverse ${tx.refId}: reversing would drop stock below zero.` };
      }
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        feedTransactions: p.feedTransactions.map((t) =>
          t.id === txId ? { ...t, status: 'Reversed', reasonNote: `${t.reasonNote} [REVERSED: ${reason}]`, updatedAt: now } : t
        ),
        auditLog: [makeAudit(p, 'feed_tx', txId, tx.refId, 'reversed', `Reversed ${tx.type} transaction ${tx.refId}. Reason: ${reason}`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: txId };
    },

    // ---- 04. OBSERVATIONS ----
    createObservation: (input) => {
      const prev = get().data;
      const id = generateId('obs');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.observationPrefix, prev.observations.length, prev.observations.map((o) => o.refId));
      const needsReview = input.exceptionFlag !== 'None' && prev.settings.requireObservationReviewOnException;
      const newObs: ObservationLog = {
        ...input,
        id,
        refId,
        reviewStatus: needsReview ? 'Pending Review' : 'Approved',
        reviewerId: needsReview ? undefined : prev.staff.find((s) => s.role === prev.settings.activeRole)?.id,
        reviewedAt: needsReview ? undefined : now,
        recordedBy: prev.settings.activeUserName,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        observations: [newObs, ...p.observations],
        auditLog: [
          makeAudit(p, 'observation', id, refId, 'created', `Logged observation ${refId}${newObs.exceptionFlag !== 'None' ? ` [${newObs.exceptionFlag}]` : ''}.`),
          ...p.auditLog.slice(0, 199),
        ],
      }));
      return {
        ok: true,
        data: id,
        warning: newObs.exceptionFlag === 'Threshold Exceeded' ? 'Operator-configured threshold exceeded — queued for review.' : undefined,
      };
    },

    reviewObservation: (id, decision, reviewNote) => {
      const prev = get().data;
      const existing = prev.observations.find((o) => o.id === id);
      if (!existing) return { ok: false, error: 'Observation not found.' };
      const now = new Date().toISOString();
      const reviewer = prev.staff.find((s) => s.role === prev.settings.activeRole);
      commit((p) => ({
        ...p,
        observations: p.observations.map((o) =>
          o.id === id ? { ...o, reviewStatus: decision, reviewerId: reviewer?.id, reviewedAt: now, reviewNote, updatedAt: now } : o
        ),
        auditLog: [
          makeAudit(p, 'observation', id, existing.refId, decision === 'Approved' ? 'approved' : 'rejected', `${decision} observation ${existing.refId}.`),
          ...p.auditLog.slice(0, 199),
        ],
      }));
      return { ok: true, data: id };
    },

    archiveObservation: (id) => {
      const prev = get().data;
      const existing = prev.observations.find((o) => o.id === id);
      if (!existing) return { ok: false, error: 'Observation not found.' };
      commit((p) => ({
        ...p,
        observations: p.observations.map((o) => (o.id === id ? { ...o, archived: true, updatedAt: new Date().toISOString() } : o)),
        auditLog: [makeAudit(p, 'observation', id, existing.refId, 'archived', `Archived observation ${existing.refId}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    restoreObservation: (id) => {
      commit((p) => ({
        ...p,
        observations: p.observations.map((o) => (o.id === id ? { ...o, archived: false, updatedAt: new Date().toISOString() } : o)),
      }));
      return { ok: true, data: id };
    },

    // ---- 05. HARVESTS ----
    createHarvest: (input) => {
      const prev = get().data;
      if (prev.harvests.some((h) => h.lotCode.toLowerCase() === input.lotCode.trim().toLowerCase())) {
        return { ok: false, error: `Harvest lot code "${input.lotCode}" already exists.` };
      }
      const batch = prev.batches.find((b) => b.id === input.batchId);
      if (!batch) return { ok: false, error: 'Linked culture batch not found.' };

      const priorCount = prev.harvests
        .filter((h) => h.batchId === batch.id && !h.archived)
        .reduce((sum, h) => sum + h.quantityCount, 0);
      const totalAfter = priorCount + input.quantityCount;
      const warning =
        prev.settings.warnHarvestExceedsStockingCount && totalAfter > batch.stockingQty
          ? `Cumulative harvested count (${totalAfter}) exceeds recorded stocking count (${batch.stockingQty}).`
          : undefined;

      const id = generateId('har');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.harvestPrefix, prev.harvests.length, prev.harvests.map((h) => h.refId));
      const newLot: HarvestLot = {
        ...input,
        id,
        refId,
        pondId: batch.pondId,
        recordedBy: prev.settings.activeUserName,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        harvests: [newLot, ...p.harvests],
        batches: p.batches.map((b) =>
          b.id === batch.id && b.status === 'Active' ? { ...b, status: 'Partially Harvested', updatedAt: now } : b
        ),
        auditLog: [
          makeAudit(p, 'harvest', id, refId, 'created', `Logged harvest lot ${newLot.lotCode} (${newLot.recordedWeight} ${newLot.weightUnit}, ${newLot.disposition}).`),
          ...p.auditLog.slice(0, 199),
        ],
      }));
      return { ok: true, data: id, warning };
    },

    updateHarvestDisposition: (id, disposition, note) => {
      const prev = get().data;
      const lot = prev.harvests.find((h) => h.id === id);
      if (!lot) return { ok: false, error: 'Harvest lot not found.' };
      if (disposition !== 'Accepted') {
        const alloc = computeHarvestLotAllocation(lot, prev.sales);
        if (alloc.allocatedWeight > 0) {
          return { ok: false, error: `Cannot change disposition to ${disposition}: ${alloc.allocatedWeight} ${lot.weightUnit} is already allocated to sales.` };
        }
      }
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        harvests: p.harvests.map((h) =>
          h.id === id ? { ...h, disposition, acceptedRejectedNote: note || h.acceptedRejectedNote, updatedAt: now } : h
        ),
        auditLog: [makeAudit(p, 'harvest', id, lot.refId, 'status_changed', `Harvest lot ${lot.lotCode} disposition set to ${disposition}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    archiveHarvest: (id) => {
      const prev = get().data;
      const lot = prev.harvests.find((h) => h.id === id);
      if (!lot) return { ok: false, error: 'Harvest lot not found.' };
      const alloc = computeHarvestLotAllocation(lot, prev.sales);
      if (alloc.allocatedWeight > 0) {
        return { ok: false, error: `Cannot archive lot ${lot.lotCode}: active sales reference this lot.` };
      }
      commit((p) => ({
        ...p,
        harvests: p.harvests.map((h) => (h.id === id ? { ...h, archived: true, updatedAt: new Date().toISOString() } : h)),
        auditLog: [makeAudit(p, 'harvest', id, lot.refId, 'archived', `Archived harvest lot ${lot.lotCode}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    restoreHarvest: (id) => {
      commit((p) => ({
        ...p,
        harvests: p.harvests.map((h) => (h.id === id ? { ...h, archived: false, updatedAt: new Date().toISOString() } : h)),
      }));
      return { ok: true, data: id };
    },

    // ---- 06. SALES & BATCH COSTS ----
    createSale: (input) => {
      const prev = get().data;
      if (prev.sales.some((s) => s.invoiceNo.toLowerCase() === input.invoiceNo.trim().toLowerCase())) {
        return { ok: false, error: `Invoice number "${input.invoiceNo}" already exists.` };
      }
      const lot = prev.harvests.find((h) => h.id === input.harvestLotId);
      if (!lot || lot.archived) return { ok: false, error: 'Harvest lot not found or archived.' };
      if (lot.disposition !== 'Accepted') {
        return { ok: false, error: `Harvest lot ${lot.lotCode} is "${lot.disposition}". Only Accepted lots can be sold.` };
      }
      const alloc = computeHarvestLotAllocation(lot, prev.sales);
      if (input.weight > alloc.availableWeight) {
        return { ok: false, error: `Cannot allocate ${input.weight} ${lot.weightUnit}: only ${alloc.availableWeight} ${lot.weightUnit} available on ${lot.lotCode}.` };
      }
      const grossAmount = roundMoney(input.weight * input.rate);
      if (input.discountAmount > grossAmount) {
        return { ok: false, error: 'Discount cannot exceed gross amount.' };
      }
      const netAmount = roundMoney(grossAmount - input.discountAmount);
      const id = generateId('sale');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.salePrefix, prev.sales.length, prev.sales.map((s) => s.refId));
      const newSale: SaleInvoice = {
        id,
        refId,
        invoiceNo: input.invoiceNo.trim(),
        saleDate: input.saleDate,
        dueDate: input.dueDate,
        buyerId: input.buyerId,
        harvestLotId: lot.id,
        batchId: lot.batchId,
        weight: roundMoney(input.weight),
        weightUnit: lot.weightUnit,
        rate: roundMoney(input.rate),
        grossAmount,
        discountAmount: roundMoney(input.discountAmount),
        netAmount,
        status: input.postImmediately ? 'Posted' : 'Draft',
        payments: [],
        returns: [],
        notes: input.notes,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        sales: [newSale, ...p.sales],
        auditLog: [
          makeAudit(p, 'sale', id, refId, input.postImmediately ? 'posted' : 'created', `Created sale ${newSale.invoiceNo} (${newSale.weight} ${newSale.weightUnit} from ${lot.lotCode}).`),
          ...p.auditLog.slice(0, 199),
        ],
      }));
      return { ok: true, data: id };
    },

    postSale: (id) => {
      const prev = get().data;
      const sale = prev.sales.find((s) => s.id === id);
      if (!sale) return { ok: false, error: 'Sale not found.' };
      if (sale.status !== 'Draft') return { ok: false, error: 'Only Draft invoices can be posted.' };
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        sales: p.sales.map((s) => (s.id === id ? { ...s, status: 'Posted', updatedAt: now } : s)),
        auditLog: [makeAudit(p, 'sale', id, sale.refId, 'posted', `Posted invoice ${sale.invoiceNo}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    recordSalePayment: (saleId, payment) => {
      const prev = get().data;
      const sale = prev.sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: 'Sale not found.' };
      if (sale.status === 'Draft' || sale.status === 'Voided' || sale.status === 'Reversed') {
        return { ok: false, error: `Cannot record payment on a ${sale.status} invoice.` };
      }
      const totals = computeSaleTotals(sale);
      if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be positive.' };
      if (payment.amount > totals.balanceDue + 0.01) {
        return { ok: false, error: `Payment exceeds balance due (${totals.balanceDue}).` };
      }
      const now = new Date().toISOString();
      const updatedSale: SaleInvoice = {
        ...sale,
        payments: [...sale.payments, { ...payment, id: generateId('pay'), amount: roundMoney(payment.amount), recordedBy: prev.settings.activeUserName }],
        updatedAt: now,
      };
      updatedSale.status = computeSaleTotals(updatedSale).derivedStatus;
      commit((p) => ({
        ...p,
        sales: p.sales.map((s) => (s.id === saleId ? updatedSale : s)),
        auditLog: [makeAudit(p, 'sale', saleId, sale.refId, 'updated', `Recorded demo payment of ${payment.amount} on ${sale.invoiceNo}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: saleId };
    },

    recordSaleReturn: (saleId, ret) => {
      const prev = get().data;
      const sale = prev.sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: 'Sale not found.' };
      if (sale.status === 'Draft' || sale.status === 'Voided' || sale.status === 'Reversed') {
        return { ok: false, error: `Cannot record return on a ${sale.status} invoice.` };
      }
      const totals = computeSaleTotals(sale);
      if (ret.weight <= 0 || ret.amount <= 0) return { ok: false, error: 'Return weight and amount must be positive.' };
      if (totals.totalReturnedWeight + ret.weight > sale.weight) {
        return { ok: false, error: 'Returned weight exceeds original sold weight.' };
      }
      const now = new Date().toISOString();
      const updatedSale: SaleInvoice = {
        ...sale,
        returns: [...sale.returns, { ...ret, id: generateId('ret'), weight: roundMoney(ret.weight), amount: roundMoney(ret.amount), recordedBy: prev.settings.activeUserName }],
        updatedAt: now,
      };
      updatedSale.status = computeSaleTotals(updatedSale).derivedStatus;
      commit((p) => ({
        ...p,
        sales: p.sales.map((s) => (s.id === saleId ? updatedSale : s)),
        auditLog: [makeAudit(p, 'sale', saleId, sale.refId, 'updated', `Recorded return credit (${ret.weight} ${sale.weightUnit}, ${ret.amount}) on ${sale.invoiceNo}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: saleId };
    },

    reverseSale: (saleId, reason) => {
      const prev = get().data;
      const sale = prev.sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: 'Sale not found.' };
      if (sale.status === 'Reversed' || sale.status === 'Voided') return { ok: false, error: 'Sale is already reversed/voided.' };
      const now = new Date().toISOString();
      commit((p) => ({
        ...p,
        sales: p.sales.map((s) =>
          s.id === saleId ? { ...s, status: 'Reversed', notes: `${s.notes ? s.notes + ' | ' : ''}REVERSED: ${reason}`, updatedAt: now } : s
        ),
        auditLog: [makeAudit(p, 'sale', saleId, sale.refId, 'reversed', `Reversed invoice ${sale.invoiceNo}. Reason: ${reason}`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: saleId };
    },

    addBatchExpense: (input) => {
      const prev = get().data;
      if (input.amount <= 0) return { ok: false, error: 'Expense amount must be greater than zero.' };
      const id = generateId('exp');
      const now = new Date().toISOString();
      const refId = generateRefId(prev.settings.numbering.expensePrefix, prev.batchExpenses.length, prev.batchExpenses.map((e) => e.refId));
      const newExp: BatchExpense = {
        ...input,
        id,
        refId,
        amount: roundMoney(input.amount),
        recordedBy: prev.settings.activeUserName,
        status: 'Posted',
        createdAt: now,
        updatedAt: now,
      };
      commit((p) => ({
        ...p,
        batchExpenses: [newExp, ...p.batchExpenses],
        auditLog: [makeAudit(p, 'expense', id, refId, 'created', `Added batch expense ${refId} (${newExp.category}).`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    reverseBatchExpense: (id) => {
      const prev = get().data;
      const exp = prev.batchExpenses.find((e) => e.id === id);
      if (!exp) return { ok: false, error: 'Expense not found.' };
      commit((p) => ({
        ...p,
        batchExpenses: p.batchExpenses.map((e) => (e.id === id ? { ...e, status: 'Reversed', updatedAt: new Date().toISOString() } : e)),
        auditLog: [makeAudit(p, 'expense', id, exp.refId, 'reversed', `Reversed batch expense ${exp.refId}.`), ...p.auditLog.slice(0, 199)],
      }));
      return { ok: true, data: id };
    },

    // ---- DATA MANAGEMENT ----
    restoreFromBackup: (raw) => {
      const check = validateBackupIntegrity(raw);
      if (!check.ok) {
        return { ok: false, error: `Backup validation failed: ${check.errors.slice(0, 3).join('; ')}` };
      }
      const next = raw as AppDataState;
      const withAudit: AppDataState = {
        ...next,
        auditLog: [makeAudit(next, 'system', 'backup', 'RESTORE', 'imported', 'Restored full workspace data from validated JSON backup.'), ...next.auditLog.slice(0, 199)],
      };
      persistState(withAudit);
      set({ data: withAudit });
      return { ok: true };
    },

    resetDemoData: () => {
      const seed = createSeedData();
      persistState(seed);
      set({ data: seed });
      get().addToast({ type: 'info', title: 'Demo data reset', description: 'Workspace restored to default synthetic seed dataset.' });
    },
  };
});
