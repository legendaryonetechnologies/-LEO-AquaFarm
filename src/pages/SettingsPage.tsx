import { useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Upload, RotateCcw, ShieldCheck, Save, Plus } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_LIST, canAccess } from '../lib/roles';
import { downloadJSON } from '../lib/export';
import { validateBackupIntegrity } from '../lib/validation';
import { formatDateTime } from '../lib/format';
import type { DictionaryItem } from '../types/domain';
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

type SettingsTab = 'profile' | 'rules' | 'dictionaries' | 'roles' | 'data' | 'audit';

export function SettingsPage() {
  const {
    data,
    updateBusinessProfile,
    updateSettings,
    updateNumbering,
    addDictionaryItem,
    toggleDictionaryItem,
    updateWaterParam,
    switchRole,
    restoreFromBackup,
    resetDemoData,
    addToast,
  } = useAppStore();

  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<SettingsTab>((searchParams.get('tab') as SettingsTab) || 'profile');
  const [profile, setProfile] = useState(data.settings.businessProfile);
  const [numbering, setNumbering] = useState(data.settings.numbering);
  const [newDictCat, setNewDictCat] = useState<DictionaryItem['category']>('species');
  const [newDictLabel, setNewDictLabel] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  const [backupPreview, setBackupPreview] = useState<{ raw: unknown; summary: string } | null>(null);
  const [backupError, setBackupError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const role = data.settings.activeRole;
  const canUpdate = canAccess(role, 'settings', 'update');
  const canBackup = canAccess(role, 'settings', 'backup');
  const canReset = canAccess(role, 'settings', 'reset');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupError('');
    setBackupPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupIntegrity(parsed);
      if (!check.ok) {
        setBackupError(`Invalid backup file: ${check.errors.slice(0, 4).join(' | ')}`);
        return;
      }
      setBackupPreview({
        raw: parsed,
        summary: `Validated backup: ${parsed.ponds.length} ponds, ${parsed.batches.length} batches, ${parsed.feedItems.length} SKUs, ${parsed.harvests.length} harvest lots, ${parsed.sales.length} invoices.`,
      });
    } catch {
      setBackupError('File is not valid JSON.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & Data Management"
        subtitle="Configure business profile, dictionaries, threshold labels, simulated roles, JSON backups, and demo reset."
      />

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'profile', label: 'Business Profile & Numbering' },
          { key: 'rules', label: 'Workflow Rules & Thresholds' },
          { key: 'dictionaries', label: 'Dictionaries' },
          { key: 'roles', label: 'Roles & Permissions' },
          { key: 'data', label: 'Backup, Restore & Reset' },
          { key: 'audit', label: 'Activity History' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as SettingsTab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tab === t.key ? 'bg-lagoon-900 text-white' : 'bg-white border border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Product Name"><input value={profile.productName} onChange={(e) => setProfile({ ...profile, productName: e.target.value })} className={inputCls} disabled={!canUpdate} /></Field>
            <Field label="Farm Organisation Name"><input value={profile.farmOrgName} onChange={(e) => setProfile({ ...profile, farmOrgName: e.target.value })} className={inputCls} disabled={!canUpdate} /></Field>
            <Field label="Address Label"><input value={profile.addressLabel} onChange={(e) => setProfile({ ...profile, addressLabel: e.target.value })} className={inputCls} disabled={!canUpdate} /></Field>
            <Field label="Contact Phone Label"><input value={profile.phoneLabel} onChange={(e) => setProfile({ ...profile, phoneLabel: e.target.value })} className={inputCls} disabled={!canUpdate} /></Field>
            <Field label="Display Currency (Demo Config)">
              <select value={profile.currency} onChange={(e) => setProfile({ ...profile, currency: e.target.value as 'INR' | 'USD' })} className={inputCls} disabled={!canUpdate}>
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </Field>
            <Field label="Date Format">
              <select value={profile.dateFormat} onChange={(e) => setProfile({ ...profile, dateFormat: e.target.value as typeof profile.dateFormat })} className={inputCls} disabled={!canUpdate}>
                <option value="dd MMM yyyy">dd MMM yyyy</option>
                <option value="yyyy-MM-dd">yyyy-MM-dd</option>
                <option value="dd/MM/yyyy">dd/MM/yyyy</option>
              </select>
            </Field>
          </div>
          <Field label="Printable Invoice Footer Note">
            <input value={profile.invoiceFooterNote} onChange={(e) => setProfile({ ...profile, invoiceFooterNote: e.target.value })} className={inputCls} disabled={!canUpdate} />
          </Field>

          <div className="border-t pt-4 dark:border-slate-800">
            <h3 className="mb-3 text-sm font-semibold">Reference Numbering Prefixes</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(numbering).map(([k, v]) => (
                <Field key={k} label={k.replace('Prefix', '')}>
                  <input value={v} onChange={(e) => setNumbering({ ...numbering, [k]: e.target.value.toUpperCase() })} className={inputCls} disabled={!canUpdate} />
                </Field>
              ))}
            </div>
          </div>

          {canUpdate && (
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  updateBusinessProfile(profile);
                  updateNumbering(numbering);
                  addToast({ type: 'success', title: 'Settings saved' });
                }}
              >
                <Save className="h-4 w-4" /> Save Profile & Prefixes
              </Button>
            </div>
          )}
        </Card>
      )}

      {tab === 'rules' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Operational Rules</h3>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={data.settings.requireSubdivisionForMultiBatch}
                onChange={(e) => updateSettings({ requireSubdivisionForMultiBatch: e.target.checked })}
                disabled={!canUpdate}
              />
              Require subdivision label when starting a second active batch on the same pond
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={data.settings.requireObservationReviewOnException}
                onChange={(e) => updateSettings({ requireObservationReviewOnException: e.target.checked })}
                disabled={!canUpdate}
              />
              Queue observations with threshold breaches for supervisor review
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={data.settings.warnHarvestExceedsStockingCount}
                onChange={(e) => updateSettings({ warnHarvestExceedsStockingCount: e.target.checked })}
                disabled={!canUpdate}
              />
              Warn when cumulative harvested count exceeds recorded stocking count
            </label>
          </Card>

          <Card className="p-5">
            <h3 className="mb-1 text-sm font-semibold">Operator-Configured Water Parameter Threshold Labels</h3>
            <p className="mb-4 text-xs text-slate-500">Fictional demonstration bounds used only to flag manually entered observation logs.</p>
            <div className="space-y-3">
              {data.waterParams.map((wp) => (
                <div key={wp.id} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-4 items-center text-xs dark:border-slate-700">
                  <div>
                    <div className="font-semibold">{wp.label}</div>
                    <div className="text-[10px] text-slate-400">Unit: {wp.unit}</div>
                  </div>
                  <Field label="Min Label">
                    <input type="number" step="0.1" value={wp.minThreshold ?? ''} onChange={(e) => updateWaterParam(wp.id, { minThreshold: Number(e.target.value) })} className={`${inputCls} py-1`} disabled={!canUpdate} />
                  </Field>
                  <Field label="Max Label">
                    <input type="number" step="0.1" value={wp.maxThreshold ?? ''} onChange={(e) => updateWaterParam(wp.id, { maxThreshold: Number(e.target.value) })} className={`${inputCls} py-1`} disabled={!canUpdate} />
                  </Field>
                  <div className="flex items-center gap-2 pt-4">
                    <input type="checkbox" checked={wp.active} onChange={(e) => updateWaterParam(wp.id, { active: e.target.checked })} disabled={!canUpdate} />
                    <span>Active in forms</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'dictionaries' && (
        <Card className="p-5 space-y-4">
          {canUpdate && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Category">
                <select value={newDictCat} onChange={(e) => setNewDictCat(e.target.value as DictionaryItem['category'])} className={`${inputCls} py-1.5`}>
                  <option value="species">Species</option>
                  <option value="grade">Grade</option>
                  <option value="areaUnit">Area Unit</option>
                  <option value="stockUnit">Stock Unit</option>
                  <option value="feedCategory">Feed Category</option>
                  <option value="productCategory">Product Category</option>
                </select>
              </Field>
              <div className="flex-1 min-w-[200px]">
                <Field label="New Label">
                  <input value={newDictLabel} onChange={(e) => setNewDictLabel(e.target.value)} placeholder="Add option..." className={`${inputCls} py-1.5`} />
                </Field>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  if (!newDictLabel.trim()) return;
                  const res = addDictionaryItem({ category: newDictCat, label: newDictLabel.trim(), active: true });
                  if (!res.ok) addToast({ type: 'error', title: 'Error', description: res.error });
                  else { addToast({ type: 'success', title: 'Dictionary option added' }); setNewDictLabel(''); }
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            {data.dictionaries.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
                <div>
                  <div className="font-medium">{d.label}</div>
                  <div className="text-[10px] uppercase text-slate-400">{d.category}</div>
                </div>
                <button
                  disabled={!canUpdate}
                  onClick={() => toggleDictionaryItem(d.id)}
                  className={`text-[11px] font-medium ${d.active ? 'text-seagreen-600' : 'text-slate-400'}`}
                >
                  {d.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="p-5 space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-lagoon-200 bg-lagoon-50 p-3 text-xs text-lagoon-900 dark:border-lagoon-800 dark:bg-lagoon-950/50 dark:text-lagoon-200">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-seagreen-600" />
            Simulated frontend role switching only — not production-grade authentication or security.
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Ponds</th>
                  <th className="px-3 py-2.5">Batches</th>
                  <th className="px-3 py-2.5">Inventory</th>
                  <th className="px-3 py-2.5">Observations</th>
                  <th className="px-3 py-2.5">Harvests</th>
                  <th className="px-3 py-2.5">Sales</th>
                  <th className="px-3 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ROLE_LIST.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5 font-semibold">{r.label}</td>
                    <td className="px-3 py-2.5">{r.permissions.ponds.create ? 'Edit' : 'Read'}</td>
                    <td className="px-3 py-2.5">{r.permissions.batches.approve ? 'Approve' : r.permissions.batches.create ? 'Edit' : 'Read'}</td>
                    <td className="px-3 py-2.5">{r.permissions.inventory.create ? 'Full' : r.permissions.inventory.issue ? 'Issue' : r.permissions.inventory.read ? 'Read' : '—'}</td>
                    <td className="px-3 py-2.5">{r.permissions.observations.review ? 'Review' : r.permissions.observations.create ? 'Log' : r.permissions.observations.read ? 'Read' : '—'}</td>
                    <td className="px-3 py-2.5">{r.permissions.harvests.grade ? 'Grade' : r.permissions.harvests.create ? 'Log' : 'Read'}</td>
                    <td className="px-3 py-2.5">{r.permissions.sales.reverse ? 'Full' : r.permissions.sales.post ? 'Post' : r.permissions.sales.read ? 'Read' : '—'}</td>
                    <td className="px-3 py-2.5">
                      {data.settings.activeRole === r.id ? (
                        <StatusBadge label="Active" tone="seagreen" />
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => switchRole(r.id)}>Switch</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">JSON Backup Export</h3>
            <p className="text-xs text-slate-500">Download a complete snapshot of all browser-stored ponds, batches, stock ledger, observations, harvests, sales, and settings.</p>
            <Button
              variant="secondary"
              disabled={!canBackup}
              onClick={() => {
                downloadJSON(`leo-aquafarm-backup-${new Date().toISOString().slice(0, 10)}.json`, data);
                addToast({ type: 'success', title: 'Backup exported' });
              }}
            >
              <Download className="h-4 w-4" /> Export JSON Backup
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">Validated JSON Restore</h3>
            <p className="text-xs text-slate-500">Checks schema version and referential integrity before overwriting local data.</p>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
            <Button variant="outline" disabled={!canBackup} onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" /> Select Backup File
            </Button>
            {backupError && <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{backupError}</div>}
            {backupPreview && (
              <div className="space-y-2 rounded-lg bg-seagreen-50 p-3 text-xs text-seagreen-900">
                <div>{backupPreview.summary}</div>
                <Button
                  size="sm"
                  onClick={() => {
                    const res = restoreFromBackup(backupPreview.raw);
                    if (!res.ok) setBackupError(res.error || 'Restore failed.');
                    else { addToast({ type: 'success', title: 'Backup restored successfully' }); setBackupPreview(null); }
                  }}
                >
                  Confirm Restore
                </Button>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3 lg:col-span-2 border-rose-200 dark:border-rose-900/50">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">Clears all local modifications and restores the default synthetic Tamil Nadu aquaculture seed dataset.</p>
            <Button variant="danger" disabled={!canReset} onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-4 w-4" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold">Activity History ({data.auditLog.length} events)</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[500px] overflow-y-auto text-xs">
            {data.auditLog.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{entry.summary}</span>
                  <div className="text-[11px] text-slate-500">{entry.actorName} ({entry.actorRole}) · {entry.entityRef}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={entry.action} tone="neutral" />
                  <span className="text-[10px] text-slate-400">{formatDateTime(entry.timestamp)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset all demo data?"
        description="This will replace all records saved in your browser with the default LEO AquaFarm demonstration dataset. Export a JSON backup first if needed."
        confirmLabel="Yes, Reset Data"
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemoData();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
