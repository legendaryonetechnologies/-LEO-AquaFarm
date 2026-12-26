import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Layers, Plus, Search, CalendarRange, List, ArrowLeft, Edit2, Archive, RotateCcw, AlertTriangle } from 'lucide-react';
import { differenceInDays, parseISO } from 'date-fns';
import { useAppStore } from '../store/useAppStore';
import type { BatchStatus, CultureBatch } from '../types/domain';
import { batchSchema } from '../lib/validation';
import { canAccess } from '../lib/roles';
import { formatCurrency, formatDate, formatNumber, todayISO } from '../lib/format';
import { computeBatchReconciliation } from '../lib/selectors';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export function BatchesPage() {
  const { id } = useParams();
  if (id) return <BatchDetailView batchId={id} />;
  return <BatchesListView />;
}

function BatchesListView() {
  const { data, createBatch, updateBatch, archiveBatch, restoreBatch, addToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CultureBatch | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CultureBatch | null>(null);

  const role = data.settings.activeRole;
  const canCreate = canAccess(role, 'batches', 'create');
  const canUpdate = canAccess(role, 'batches', 'update');
  const canArchive = canAccess(role, 'batches', 'archive');

  const speciesOptions = data.dictionaries.filter((d) => d.category === 'species' && d.active);
  const activePonds = data.ponds.filter((p) => !p.archived);
  const seedSuppliers = data.suppliers.filter((s) => s.active);

  const [form, setForm] = useState({
    batchCode: '',
    pondId: activePonds[0]?.id || '',
    subdivisionLabel: '',
    speciesLabel: speciesOptions[0]?.label || '',
    stockingDate: todayISO(),
    stockingQty: 50000,
    stockingUnit: 'PL Count',
    supplierId: seedSuppliers[0]?.id || '',
    targetHarvestDate: todayISO(),
    supervisorId: data.staff.find((s) => s.role === 'pond_supervisor')?.id || data.staff[0]?.id || '',
    status: 'Active' as BatchStatus,
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      openCreate(searchParams.get('pondId') || undefined);
      searchParams.delete('new');
      searchParams.delete('pondId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = (presetPondId?: string) => {
    setEditing(null);
    setForm({
      batchCode: '',
      pondId: presetPondId || activePonds[0]?.id || '',
      subdivisionLabel: '',
      speciesLabel: speciesOptions[0]?.label || 'Whiteleg Shrimp (Vannamei)',
      stockingDate: todayISO(),
      stockingQty: 50000,
      stockingUnit: 'PL Count',
      supplierId: seedSuppliers[0]?.id || '',
      targetHarvestDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      supervisorId: data.staff.find((s) => s.role === 'pond_supervisor')?.id || data.staff[0]?.id || '',
      status: 'Active',
      notes: '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (b: CultureBatch) => {
    setEditing(b);
    setForm({
      batchCode: b.batchCode,
      pondId: b.pondId,
      subdivisionLabel: b.subdivisionLabel || '',
      speciesLabel: b.speciesLabel,
      stockingDate: b.stockingDate,
      stockingQty: b.stockingQty,
      stockingUnit: b.stockingUnit,
      supplierId: b.supplierId,
      targetHarvestDate: b.targetHarvestDate,
      supervisorId: b.supervisorId,
      status: b.status,
      notes: b.notes || '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = batchSchema.safeParse({
      ...form,
      stockingQty: Number(form.stockingQty),
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) map[String(i.path[0])] = i.message;
      });
      setErrors(map);
      return;
    }

    const res = editing ? updateBatch(editing.id, parsed.data) : createBatch(parsed.data);
    if (!res.ok) {
      setErrors({ pondId: res.error || 'Cannot save batch.' });
      addToast({ type: 'error', title: 'Batch rule check failed', description: res.error });
      return;
    }
    if (res.warning) {
      addToast({ type: 'warning', title: 'Batch saved with note', description: res.warning });
    } else {
      addToast({ type: 'success', title: editing ? `Batch ${parsed.data.batchCode} updated` : `Batch ${parsed.data.batchCode} created` });
    }
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.batches.filter((b) => {
      if (!showArchived && b.archived) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (q) {
        const pondCode = data.ponds.find((p) => p.id === b.pondId)?.pondCode.toLowerCase() || '';
        return (
          b.batchCode.toLowerCase().includes(q) ||
          b.refId.toLowerCase().includes(q) ||
          b.speciesLabel.toLowerCase().includes(q) ||
          pondCode.includes(q)
        );
      }
      return true;
    });
  }, [data.batches, data.ponds, search, statusFilter, showArchived]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Culture Batches"
        subtitle="One active batch per pond unless a valid subdivision label is specified. Full historical batch trace."
        actions={
          <>
            <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'table' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
              <button
                onClick={() => setViewMode('timeline')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'timeline' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <CalendarRange className="h-3.5 w-3.5" /> Batch Timeline
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={() => openCreate()}>
                <Plus className="h-3.5 w-3.5" /> New Batch
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search batch code, ref, pond, species..." className={`${inputCls} pl-9 py-1.5`} />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} w-auto py-1.5`}>
            <option value="all">All Statuses</option>
            <option value="Planned">Planned</option>
            <option value="Active">Active</option>
            <option value="Partially Harvested">Partially Harvested</option>
            <option value="Harvested">Harvested</option>
            <option value="Closed">Closed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="rounded" />
            Show archived
          </label>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title="No batches found"
          description="Create a culture batch or adjust filters."
          action={canCreate ? <Button size="sm" onClick={() => openCreate()}>New Batch</Button> : undefined}
        />
      ) : viewMode === 'timeline' ? (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="text-xs text-slate-500">Elapsed schedule progress relative to recorded stocking date and target harvest date.</div>
          <div className="space-y-3">
            {filtered.map((b) => {
              const pond = data.ponds.find((p) => p.id === b.pondId);
              const totalDays = Math.max(1, differenceInDays(parseISO(b.targetHarvestDate), parseISO(b.stockingDate)));
              const elapsedDays = differenceInDays(new Date(), parseISO(b.stockingDate));
              const pct = Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));
              const overdue = (b.status === 'Active' || b.status === 'Partially Harvested') && b.targetHarvestDate < todayISO();
              return (
                <div key={b.id} className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link to={`/batches/${b.id}`} className="text-sm font-bold text-lagoon-950 hover:text-seagreen-600 dark:text-white">
                        {b.batchCode}
                      </Link>
                      <span className="ml-2 text-xs text-slate-500">
                        {pond?.pondCode} {b.subdivisionLabel ? `(${b.subdivisionLabel})` : ''} · {b.speciesLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {overdue && <StatusBadge label="Past Target" tone="rose" />}
                      <StatusBadge label={b.status} />
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-3 text-[11px] text-slate-500">
                    <span className="w-24 shrink-0">{formatDate(b.stockingDate)}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${overdue ? 'bg-rose-500' : b.status === 'Closed' || b.status === 'Harvested' ? 'bg-lagoon-600' : 'bg-seagreen-500'}`}
                        style={{ width: `${b.status === 'Planned' ? 0 : pct}%` }}
                      />
                    </div>
                    <span className="w-24 shrink-0 text-right">{formatDate(b.targetHarvestDate)}</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-400">
                    {b.status === 'Planned' ? 'Scheduled future start' : `Day ${Math.max(0, elapsedDays)} of ${totalDays} (${pct}%) · Stocked: ${formatNumber(b.stockingQty, 0)} ${b.stockingUnit}`}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Batch Code</th>
                  <th className="px-4 py-3">Pond / Subdivision</th>
                  <th className="px-4 py-3">Species Label</th>
                  <th className="px-4 py-3">Stocking Date / Qty</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Target Harvest</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((b) => {
                  const pond = data.ponds.find((p) => p.id === b.pondId);
                  const sup = data.suppliers.find((s) => s.id === b.supplierId);
                  const overdue = (b.status === 'Active' || b.status === 'Partially Harvested') && b.targetHarvestDate < todayISO();
                  return (
                    <tr key={b.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{b.refId}</td>
                      <td className="px-4 py-3">
                        <Link to={`/batches/${b.id}`} className="font-semibold text-lagoon-900 hover:text-seagreen-600 dark:text-seagreen-300">
                          {b.batchCode}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {pond ? <Link to={`/ponds/${pond.id}`} className="hover:underline font-medium">{pond.pondCode}</Link> : '—'}
                        {b.subdivisionLabel && <div className="text-[10px] text-slate-500">{b.subdivisionLabel}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs">{b.speciesLabel}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <div>{formatDate(b.stockingDate)}</div>
                        <div className="text-[11px] text-slate-500">{formatNumber(b.stockingQty, 0)} {b.stockingUnit}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{sup?.name.replace(' (Fictional)', '') || '—'}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span className={overdue ? 'font-semibold text-rose-600' : ''}>{formatDate(b.targetHarvestDate)}</span>
                      </td>
                      <td className="px-4 py-3"><StatusBadge label={b.status} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canUpdate && !b.archived && (
                            <button onClick={() => openEdit(b)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Edit">
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && !b.archived && (
                            <button onClick={() => setArchiveTarget(b)} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600" title="Archive">
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && b.archived && (
                            <button onClick={() => { restoreBatch(b.id); addToast({ type: 'success', title: `Restored ${b.batchCode}` }); }} className="rounded p-1.5 text-seagreen-600" title="Restore">
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} title={editing ? `Edit Batch — ${editing.batchCode}` : 'Create Culture Batch'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Batch Code" required error={errors.batchCode}>
              <input value={form.batchCode} onChange={(e) => setForm({ ...form, batchCode: e.target.value })} placeholder="e.g., VAN-NGP4-Q1" className={inputCls} />
            </Field>
            <Field label="Pond" required error={errors.pondId}>
              <select value={form.pondId} onChange={(e) => setForm({ ...form, pondId: e.target.value })} className={inputCls}>
                {activePonds.map((p) => (
                  <option key={p.id} value={p.id}>{p.pondCode} ({p.speciesCategory.split(' (')[0]})</option>
                ))}
              </select>
            </Field>
            <Field label="Subdivision Label (optional)" hint="Required if pond already has another active batch.">
              <input value={form.subdivisionLabel} onChange={(e) => setForm({ ...form, subdivisionLabel: e.target.value })} placeholder="e.g., Bay A (North)" className={inputCls} />
            </Field>
            <Field label="Species Label" required error={errors.speciesLabel}>
              <select value={form.speciesLabel} onChange={(e) => setForm({ ...form, speciesLabel: e.target.value })} className={inputCls}>
                {speciesOptions.map((s) => (
                  <option key={s.id} value={s.label}>{s.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Stocking Date" required error={errors.stockingDate}>
              <input type="date" value={form.stockingDate} onChange={(e) => setForm({ ...form, stockingDate: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Target Harvest Date" required error={errors.targetHarvestDate}>
              <input type="date" value={form.targetHarvestDate} onChange={(e) => setForm({ ...form, targetHarvestDate: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Recorded Stocking Quantity" required error={errors.stockingQty}>
              <input type="number" min="1" value={form.stockingQty} onChange={(e) => setForm({ ...form, stockingQty: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Stocking Unit" required error={errors.stockingUnit}>
              <input value={form.stockingUnit} onChange={(e) => setForm({ ...form, stockingUnit: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Seed Supplier" required error={errors.supplierId}>
              <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className={inputCls}>
                {seedSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Supervisor" required error={errors.supervisorId}>
              <select value={form.supervisorId} onChange={(e) => setForm({ ...form, supervisorId: e.target.value })} className={inputCls}>
                {data.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Status" required>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as BatchStatus })} className={inputCls}>
                <option value="Planned">Planned</option>
                <option value="Active">Active</option>
                <option value="Partially Harvested">Partially Harvested</option>
                <option value="Harvested">Harvested</option>
                <option value="Closed">Closed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </Field>
          </div>
          <Field label="Notes">
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Batch'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive batch ${archiveTarget?.batchCode}?`}
        description="Archived batches stay linked for audit history and can be restored."
        confirmLabel="Archive"
        danger
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (!archiveTarget) return;
          archiveBatch(archiveTarget.id);
          addToast({ type: 'success', title: `Archived ${archiveTarget.batchCode}` });
          setArchiveTarget(null);
        }}
      />
    </div>
  );
}

function BatchDetailView({ batchId }: { batchId: string }) {
  const { data, transitionBatchStatus, addToast } = useAppStore();
  const navigate = useNavigate();
  const batch = data.batches.find((b) => b.id === batchId);

  if (!batch) {
    return <EmptyState icon={<Layers className="h-6 w-6" />} title="Batch not found" description="Requested batch does not exist." action={<Button size="sm" onClick={() => navigate('/batches')}>Back</Button>} />;
  }

  const pond = data.ponds.find((p) => p.id === batch.pondId);
  const sup = data.suppliers.find((s) => s.id === batch.supplierId);
  const recon = computeBatchReconciliation(batch, data);
  const currency = data.settings.businessProfile.currency;

  const linkedFeedTx = data.feedTransactions.filter((t) => t.batchId === batch.id);
  const linkedObs = data.observations.filter((o) => o.batchId === batch.id && !o.archived);
  const linkedHarvests = data.harvests.filter((h) => h.batchId === batch.id && !h.archived);
  const linkedSales = data.sales.filter((s) => s.batchId === batch.id && !s.archived);
  const canApprove = canAccess(data.settings.activeRole, 'batches', 'approve');

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate('/batches')}>
        <ArrowLeft className="h-3.5 w-3.5" /> Culture Batches
      </Button>

      <PageHeader
        title={`${batch.batchCode} ${batch.subdivisionLabel ? `(${batch.subdivisionLabel})` : ''}`}
        subtitle={`Ref: ${batch.refId} · Pond ${pond?.pondCode || '—'} · ${batch.speciesLabel}`}
        badge={<StatusBadge label={batch.status} />}
        actions={
          <>
            {canApprove && batch.status === 'Planned' && (
              <Button size="sm" variant="secondary" onClick={() => {
                const res = transitionBatchStatus(batch.id, 'Active', 'Activated batch from detail view.');
                if (!res.ok) addToast({ type: 'error', title: 'Blocked', description: res.error });
                else addToast({ type: 'success', title: 'Batch activated' });
              }}>
                Activate Batch
              </Button>
            )}
            {canApprove && (batch.status === 'Harvested' || batch.status === 'Partially Harvested') && (
              <Button size="sm" variant="outline" onClick={() => {
                transitionBatchStatus(batch.id, 'Closed', 'Batch closed and reconciled.');
                addToast({ type: 'success', title: 'Batch closed' });
              }}>
                Close Batch
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => navigate(`/harvests?new=1&batchId=${batch.id}`)}>
              Log Harvest
            </Button>
          </>
        }
      />

      {recon.countExceedsStocking && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Cumulative harvested count ({formatNumber(recon.totalHarvestCount, 0)}) exceeds recorded stocking count ({formatNumber(batch.stockingQty, 0)}). Review harvest reconciliation notes.
        </div>
      )}

      {/* Reconciliation Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Stocking vs Harvest Count</div>
          <div className="mt-1 text-lg font-bold text-lagoon-950 dark:text-white">
            {formatNumber(recon.totalHarvestCount, 0)} <span className="text-xs font-normal text-slate-400">/ {formatNumber(batch.stockingQty, 0)}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{formatNumber(recon.totalHarvestWeight)} kg harvested</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Net Feed Issued Cost</div>
          <div className="mt-1 text-lg font-bold text-lagoon-950 dark:text-white">{formatCurrency(recon.feedCost, currency)}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">Other exp: {formatCurrency(recon.otherExpenses, currency)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Net Posted Sales</div>
          <div className="mt-1 text-lg font-bold text-seagreen-700 dark:text-seagreen-300">{formatCurrency(recon.netRevenue, currency)}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">Returns: {formatCurrency(recon.salesReturns, currency)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Recorded Batch Margin</div>
          <div className={`mt-1 text-lg font-bold ${recon.margin >= 0 ? 'text-seagreen-700 dark:text-seagreen-300' : 'text-rose-600'}`}>
            {formatCurrency(recon.margin, currency)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Margin: {recon.marginPercent}%</div>
        </Card>
      </div>

      {/* Traceability Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4 text-xs space-y-2">
          <h3 className="text-sm font-semibold text-lagoon-950 dark:text-white">Batch Metadata</h3>
          <div className="grid grid-cols-2 gap-y-1.5">
            <span className="text-slate-500">Pond</span><Link to={`/ponds/${batch.pondId}`} className="font-medium text-seagreen-700 hover:underline">{pond?.pondCode || '—'}</Link>
            <span className="text-slate-500">Supplier</span><span className="font-medium">{sup?.name || '—'}</span>
            <span className="text-slate-500">Stocking Date</span><span className="font-medium">{formatDate(batch.stockingDate)}</span>
            <span className="text-slate-500">Target Harvest</span><span className="font-medium">{formatDate(batch.targetHarvestDate)}</span>
            <span className="text-slate-500">Approved By</span><span className="font-medium">{batch.approvedBy || 'Pending'}</span>
          </div>
          {batch.notes && <div className="mt-2 rounded bg-slate-50 p-2.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{batch.notes}</div>}
        </Card>

        <Card className="p-4 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-lagoon-950 dark:text-white">Feed Issues & Returns ({linkedFeedTx.length})</h3>
          {linkedFeedTx.length === 0 ? <p className="text-slate-500">No feed transactions linked.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
              {linkedFeedTx.map((t) => {
                const item = data.feedItems.find((i) => i.id === t.itemId);
                return (
                  <div key={t.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold">{t.type}</span> · {item?.sku} ({t.quantity} {item?.unit})
                      <div className="text-[10px] text-slate-400">{formatDate(t.txDate)} · {t.refId}</div>
                    </div>
                    <StatusBadge label={t.status} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-4 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-lagoon-950 dark:text-white">Harvest Lots ({linkedHarvests.length})</h3>
          {linkedHarvests.length === 0 ? <p className="text-slate-500">No harvest lots logged yet.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedHarvests.map((h) => (
                <Link key={h.id} to={`/harvests/${h.id}`} className="flex items-center justify-between py-2 hover:text-seagreen-700">
                  <div>
                    <div className="font-semibold">{h.lotCode} · {h.grade}</div>
                    <div className="text-[10px] text-slate-500">{formatDate(h.harvestDate)} · {h.recordedWeight} {h.weightUnit} ({formatNumber(h.quantityCount, 0)} count)</div>
                  </div>
                  <StatusBadge label={h.disposition} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 text-xs">
          <h3 className="mb-2 text-sm font-semibold text-lagoon-950 dark:text-white">Linked Sales ({linkedSales.length}) & Observations ({linkedObs.length})</h3>
          {linkedSales.length === 0 ? <p className="text-slate-500">No sales invoices linked yet.</p> : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedSales.map((s) => (
                <Link key={s.id} to={`/sales/${s.id}`} className="flex items-center justify-between py-2 hover:text-seagreen-700">
                  <div>
                    <div className="font-semibold">{s.invoiceNo}</div>
                    <div className="text-[10px] text-slate-500">{formatDate(s.saleDate)} · {formatCurrency(s.netAmount, currency)}</div>
                  </div>
                  <StatusBadge label={s.status} />
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
