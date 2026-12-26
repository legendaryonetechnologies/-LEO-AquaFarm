import type { RoleDefinition, UserRole } from '../types/domain';

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  farm_owner: {
    id: 'farm_owner',
    label: 'Farm Owner (Admin Demo)',
    description: 'Full demonstration access across all ponds, batches, stock, observations, harvests, sales, reports, and settings.',
    permissions: {
      ponds: { read: true, create: true, update: true, archive: true },
      batches: { read: true, create: true, update: true, approve: true, archive: true },
      inventory: { read: true, create: true, update: true, issue: true, adjust: true, archive: true },
      observations: { read: true, create: true, update: true, review: true, archive: true },
      harvests: { read: true, create: true, update: true, grade: true, archive: true },
      sales: { read: true, create: true, update: true, post: true, reverse: true, archive: true },
      reports: { read: true, export: true },
      settings: { read: true, update: true, backup: true, reset: true },
    },
  },
  pond_supervisor: {
    id: 'pond_supervisor',
    label: 'Pond Supervisor',
    description: 'Manages pond records, culture batches, observation reviews, and harvest logging.',
    permissions: {
      ponds: { read: true, create: true, update: true, archive: false },
      batches: { read: true, create: true, update: true, approve: true, archive: false },
      inventory: { read: true, create: false, update: false, issue: true, adjust: false, archive: false },
      observations: { read: true, create: true, update: true, review: true, archive: false },
      harvests: { read: true, create: true, update: true, grade: true, archive: false },
      sales: { read: true, create: false, update: false, post: false, reverse: false, archive: false },
      reports: { read: true, export: true },
      settings: { read: true, update: false, backup: false, reset: false },
    },
  },
  stock_clerk: {
    id: 'stock_clerk',
    label: 'Stock Clerk',
    description: 'Maintains feed & supplies items, receipts, batch issues, returns, and stock adjustments.',
    permissions: {
      ponds: { read: true, create: false, update: false, archive: false },
      batches: { read: true, create: false, update: false, approve: false, archive: false },
      inventory: { read: true, create: true, update: true, issue: true, adjust: true, archive: false },
      observations: { read: true, create: false, update: false, review: false, archive: false },
      harvests: { read: true, create: false, update: false, grade: false, archive: false },
      sales: { read: false, create: false, update: false, post: false, reverse: false, archive: false },
      reports: { read: true, export: true },
      settings: { read: true, update: false, backup: false, reset: false },
    },
  },
  field_recorder: {
    id: 'field_recorder',
    label: 'Field Recorder',
    description: 'Enters observation logs, feed issue slips, and draft harvest counts.',
    permissions: {
      ponds: { read: true, create: false, update: false, archive: false },
      batches: { read: true, create: false, update: false, approve: false, archive: false },
      inventory: { read: true, create: false, update: false, issue: true, adjust: false, archive: false },
      observations: { read: true, create: true, update: true, review: false, archive: false },
      harvests: { read: true, create: true, update: false, grade: false, archive: false },
      sales: { read: false, create: false, update: false, post: false, reverse: false, archive: false },
      reports: { read: true, export: false },
      settings: { read: true, update: false, backup: false, reset: false },
    },
  },
  sales_user: {
    id: 'sales_user',
    label: 'Sales User',
    description: 'Allocates accepted harvest lots, creates buyer invoices, records demo payments and returns.',
    permissions: {
      ponds: { read: true, create: false, update: false, archive: false },
      batches: { read: true, create: false, update: false, approve: false, archive: false },
      inventory: { read: false, create: false, update: false, issue: false, adjust: false, archive: false },
      observations: { read: false, create: false, update: false, review: false, archive: false },
      harvests: { read: true, create: false, update: false, grade: false, archive: false },
      sales: { read: true, create: true, update: true, post: true, reverse: false, archive: false },
      reports: { read: true, export: true },
      settings: { read: true, update: false, backup: false, reset: false },
    },
  },
};

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLE_DEFINITIONS);

export function canAccess(role: UserRole, section: keyof RoleDefinition['permissions'], action: string): boolean {
  const perms = ROLE_DEFINITIONS[role]?.permissions[section] as Record<string, boolean> | undefined;
  return Boolean(perms?.[action]);
}
