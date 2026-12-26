import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Waves,
  Plus,
  LayoutGrid,
  List,
  Search,
  Edit2,
  Archive,
  RotateCcw,
  ArrowLeft,
  Layers,
  Activity,
  Scale,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { Pond, PondStatus } from '../types/domain';
import { pondSchema } from '../lib/validation';
import { canAccess } from '../lib/roles';
import { formatDate, formatDateTime, formatNumber } from '../lib/format';
import { getActiveBatchesForPond } from '../lib/selectors';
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

export function PondsPage() {
  const { id } = useParams();
  if (id) return <PondDetailView pondId={id} />;
  return <PondsListView />;
}

function PondsListView() {
  const { data, createPond, updatePond, archivePond, restorePond, addToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [search, setSearch] = useState('');
  const [farmFilter, setFarmFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Pond | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Pond | null>(null);

  const role = data.settings.activeRole;
  const canCreate = canAccess(role, 'ponds', 'create');
  const canUpdate = canAccess(role, 'ponds', 'update');
  const canArchive = canAccess(role, 'ponds', 'archive');

  const speciesOptions = data.dictionaries.filter((d) => d.category === 'species' && d.active);
  const areaUnits = data.dictionaries.filter((d) => d.category === 'areaUnit' && d.active);

  const [form, setForm] = useState({
    farmId: data.farms[0]?.id || '',
    pondCode: '',
    area: 1,
    areaUnit: areaUnits[0]?.label || 'Acres',
    capacityLabel: 100000,
    capacityUnit: 'count label',
    speciesCategory: speciesOptions[0]?.label || 'Whiteleg Shrimp (Vannamei)',
    status: 'Active' as PondStatus,
    locationNote: '',
    supervisorId: data.staff[0]?.id || '',
    revisionNote: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      openCreate();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      farmId: data.farms[0]?.id || '',
      pondCode: '',
      area: 1.0,
      areaUnit: areaUnits[0]?.label || 'Acres',
      capacityLabel: 100000,
      capacityUnit: 'count label',
      speciesCategory: speciesOptions[0]?.label || 'Whiteleg Shrimp (Vannamei)',
      status: 'Fallow',
      locationNote: '',
      supervisorId: data.staff.find((s) => s.role === 'pond_supervisor')?.id || data.staff[0]?.id || '',
      revisionNote: '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (pond: Pond) => {
    setEditing(pond);
    setForm({
      farmId: pond.farmId,
      pondCode: pond.pondCode,
      area: pond.area,
      areaUnit: pond.areaUnit,
      capacityLabel: pond.capacityLabel,
      capacityUnit: pond.capacityUnit,
      speciesCategory: pond.speciesCategory,
      status: pond.status,
      locationNote: pond.locationNote,
      supervisorId: pond.supervisorId,
      revisionNote: '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = pondSchema.safeParse({
      ...form,
      area: Number(form.area),
      capacityLabel: Number(form.capacityLabel),
    });
    if (!parsed.success) {
      const errMap: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) errMap[String(i.path[0])] = i.message;
      });
      setErrors(errMap);
      return;
    }

    const res = editing
      ? updatePond(editing.id, { ...parsed.data, locationNote: parsed.data.locationNote || '' }, form.revisionNote || undefined)
      : createPond({ ...parsed.data, locationNote: parsed.data.locationNote || '' });

    if (!res.ok) {
      setErrors({ pondCode: res.error || 'Could not save pond.' });
      addToast({ type: 'error', title: 'Validation failed', description: res.error });
      return;
    }
    addToast({
      type: 'success',
      title: editing ? `Pond ${parsed.data.pondCode} updated` : `Pond ${parsed.data.pondCode} registered`,
    });
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.ponds.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (farmFilter !== 'all' && p.farmId !== farmFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const farmName = data.farms.find((f) => f.id === p.farmId)?.name.toLowerCase() || '';
        return (
          p.pondCode.toLowerCase().includes(q) ||
          p.refId.toLowerCase().includes(q) ||
          p.speciesCategory.toLowerCase().includes(q) ||
          farmName.includes(q)
        );
      }
      return true;
    });
  }, [data.ponds, data.farms, search, farmFilter, statusFilter, showArchived]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Ponds & Facility Registry"
        subtitle="Pond profiles and recorded availability labels. No aquaculture setup or operating instructions."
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
                onClick={() => setViewMode('grid')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'grid' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Pond Grid
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Register Pond
              </Button>
            )}
          </>
        }
      />

      {/* Filter bar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pond ID, ref, species, farm..."
              className={`${inputCls} pl-9 py-1.5`}
            />
          </div>
          <select value={farmFilter} onChange={(e) => setFarmFilter(e.target.value)} className={`${inputCls} w-auto py-1.5`}>
            <option value="all">All Farms</option>
            {data.farms.map((f) => (
              <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} w-auto py-1.5`}>
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Fallow">Fallow</option>
            <option value="Maintenance">Maintenance</option>
            <option value="Archived">Archived</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="rounded" />
            Show archived
          </label>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Waves className="h-6 w-6" />}
          title="No ponds matched"
          description="Adjust filters or register a new pond profile."
          action={canCreate ? <Button size="sm" onClick={openCreate}>Register Pond</Button> : undefined}
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => {
            const farm = data.farms.find((f) => f.id === p.farmId);
            const sup = data.staff.find((s) => s.id === p.supervisorId);
            const activeBatches = getActiveBatchesForPond(p.id, data.batches);
            return (
              <Card key={p.id} className="flex flex-col justify-between p-4 hover:border-seagreen-400 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/ponds/${p.id}`} className="text-base font-bold text-lagoon-950 hover:text-seagreen-700 dark:text-white">
                      {p.pondCode}
                    </Link>
                    <StatusBadge label={p.archived ? 'Archived' : p.status} />
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-400">{p.refId}</div>
                  <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <div><span className="text-slate-400">Farm:</span> {farm?.name || '—'}</div>
                    <div><span className="text-slate-400">Area:</span> {p.area} {p.areaUnit} · Cap: {formatNumber(p.capacityLabel, 0)}</div>
                    <div><span className="text-slate-400">Species:</span> {p.speciesCategory}</div>
                    <div><span className="text-slate-400">Supervisor:</span> {sup?.name || '—'}</div>
                    <div><span className="text-slate-400">Active Batches:</span> {activeBatches.length}</div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button onClick={() => navigate(`/ponds/${p.id}`)} className="text-xs font-medium text-seagreen-700 hover:underline dark:text-seagreen-300">
                    View Detail →
                  </button>
                  {canUpdate && !p.archived && (
                    <button onClick={() => openEdit(p)} className="text-xs text-slate-500 hover:text-slate-800">
                      Edit
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Farm</th>
                  <th className="px-4 py-3">Pond ID</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">Capacity Label</th>
                  <th className="px-4 py-3">Species Category</th>
                  <th className="px-4 py-3">Supervisor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p) => {
                  const farm = data.farms.find((f) => f.id === p.farmId);
                  const sup = data.staff.find((s) => s.id === p.supervisorId);
                  const activeBatches = getActiveBatchesForPond(p.id, data.batches);
                  return (
                    <tr key={p.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.refId}</td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">{farm?.code || '—'}</td>
                      <td className="px-4 py-3">
                        <Link to={`/ponds/${p.id}`} className="font-semibold text-lagoon-900 hover:text-seagreen-600 dark:text-seagreen-300">
                          {p.pondCode}
                        </Link>
                        {activeBatches.length > 0 && (
                          <div className="text-[10px] text-seagreen-600">{activeBatches.length} active batch</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{p.area} {p.areaUnit}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{formatNumber(p.capacityLabel, 0)} {p.capacityUnit}</td>
                      <td className="px-4 py-3 text-xs">{p.speciesCategory}</td>
                      <td className="px-4 py-3 text-xs">{sup?.name || '—'}</td>
                      <td className="px-4 py-3"><StatusBadge label={p.archived ? 'Archived' : p.status} /></td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(p.updatedAt)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canUpdate && !p.archived && (
                            <button onClick={() => openEdit(p)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Edit">
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && !p.archived && (
                            <button onClick={() => setArchiveTarget(p)} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600" title="Archive">
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && p.archived && (
                            <button
                              onClick={() => {
                                restorePond(p.id);
                                addToast({ type: 'success', title: `Restored ${p.pondCode}` });
                              }}
                              className="rounded p-1.5 text-seagreen-600 hover:bg-seagreen-50"
                              title="Restore"
                            >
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit Pond — ${editing.pondCode}` : 'Register Pond'}
        subtitle="Record pond profile metadata and availability status."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Farm Site" required error={errors.farmId}>
              <select value={form.farmId} onChange={(e) => setForm({ ...form, farmId: e.target.value })} className={inputCls}>
                {data.farms.map((f) => (
                  <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Pond ID / Code" required error={errors.pondCode}>
              <input value={form.pondCode} onChange={(e) => setForm({ ...form, pondCode: e.target.value })} placeholder="e.g., NGP-P06" className={inputCls} />
            </Field>
            <Field label="Area" required error={errors.area}>
              <input type="number" step="0.01" min="0.01" value={form.area} onChange={(e) => setForm({ ...form, area: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Area Unit" required error={errors.areaUnit}>
              <select value={form.areaUnit} onChange={(e) => setForm({ ...form, areaUnit: e.target.value })} className={inputCls}>
                {areaUnits.map((u) => (
                  <option key={u.id} value={u.label}>{u.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Capacity Label" required error={errors.capacityLabel}>
              <input type="number" min="0" value={form.capacityLabel} onChange={(e) => setForm({ ...form, capacityLabel: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Capacity Unit" required error={errors.capacityUnit}>
              <input value={form.capacityUnit} onChange={(e) => setForm({ ...form, capacityUnit: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Species Category" required error={errors.speciesCategory}>
              <select value={form.speciesCategory} onChange={(e) => setForm({ ...form, speciesCategory: e.target.value })} className={inputCls}>
                {speciesOptions.map((s) => (
                  <option key={s.id} value={s.label}>{s.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Status" required error={errors.status}>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as PondStatus })} className={inputCls}>
                <option value="Active">Active</option>
                <option value="Fallow">Fallow</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </Field>
            <Field label="Assigned Supervisor" required error={errors.supervisorId}>
              <select value={form.supervisorId} onChange={(e) => setForm({ ...form, supervisorId: e.target.value })} className={inputCls}>
                {data.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.designation})</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Location Note" hint="Fictional descriptive note only — no operating instructions.">
            <textarea rows={2} value={form.locationNote} onChange={(e) => setForm({ ...form, locationNote: e.target.value })} className={inputCls} />
          </Field>
          {editing && (
            <Field label="Revision Note">
              <input value={form.revisionNote} onChange={(e) => setForm({ ...form, revisionNote: e.target.value })} placeholder="Briefly describe this update..." className={inputCls} />
            </Field>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Register Pond'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive pond ${archiveTarget?.pondCode}?`}
        description="Archived ponds remain linked in historical records and can be restored later. Ponds with active batches cannot be archived."
        confirmLabel="Archive Pond"
        danger
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (!archiveTarget) return;
          const res = archivePond(archiveTarget.id);
          if (!res.ok) addToast({ type: 'error', title: 'Archive blocked', description: res.error });
          else addToast({ type: 'success', title: `Archived ${archiveTarget.pondCode}` });
          setArchiveTarget(null);
        }}
      />
    </div>
  );
}

function PondDetailView({ pondId }: { pondId: string }) {
  const { data } = useAppStore();
  const navigate = useNavigate();
  const pond = data.ponds.find((p) => p.id === pondId);

  if (!pond) {
    return (
      <EmptyState
        icon={<Waves className="h-6 w-6" />}
        title="Pond not found"
        description="The requested pond record does not exist."
        action={<Button size="sm" onClick={() => navigate('/ponds')}>Back to Ponds</Button>}
      />
    );
  }

  const farm = data.farms.find((f) => f.id === pond.farmId);
  const sup = data.staff.find((s) => s.id === pond.supervisorId);
  const linkedBatches = data.batches.filter((b) => b.pondId === pond.id && !b.archived);
  const linkedObs = data.observations.filter((o) => o.pondId === pond.id && !o.archived);
  const linkedHarvests = data.harvests.filter((h) => h.pondId === pond.id && !h.archived);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/ponds')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Ponds
        </Button>
      </div>

      <PageHeader
        title={`${pond.pondCode} — ${farm?.name || ''}`}
        subtitle={`Ref: ${pond.refId} · ${pond.speciesCategory}`}
        badge={<StatusBadge label={pond.archived ? 'Archived' : pond.status} />}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => navigate(`/batches?new=1&pondId=${pond.id}`)}>
              <Plus className="h-3.5 w-3.5" /> Start Batch
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/observations?new=1&pondId=${pond.id}`)}>
              Log Observation
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 space-y-2.5 text-xs">
          <h3 className="text-sm font-semibold text-lagoon-950 dark:text-white">Pond Profile</h3>
          <div className="grid grid-cols-2 gap-y-2">
            <span className="text-slate-500">Farm Site</span><span className="font-medium">{farm?.name || '—'}</span>
            <span className="text-slate-500">Area</span><span className="font-medium">{pond.area} {pond.areaUnit}</span>
            <span className="text-slate-500">Capacity Label</span><span className="font-medium">{formatNumber(pond.capacityLabel, 0)} {pond.capacityUnit}</span>
            <span className="text-slate-500">Supervisor</span><span className="font-medium">{sup?.name || '—'}</span>
            <span className="text-slate-500">Updated</span><span className="font-medium">{formatDateTime(pond.updatedAt)}</span>
          </div>
          {pond.locationNote && (
            <div className="rounded-lg bg-slate-50 p-2.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {pond.locationNote}
            </div>
          )}
        </Card>

        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-lagoon-950 dark:text-white">
              <Layers className="h-4 w-4 text-seagreen-600" /> Linked Culture Batches ({linkedBatches.length})
            </h3>
          </div>
          {linkedBatches.length === 0 ? (
            <p className="text-xs text-slate-500">No culture batches recorded on this pond yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {linkedBatches.map((b) => (
                <Link key={b.id} to={`/batches/${b.id}`} className="flex items-center justify-between py-2.5 hover:text-seagreen-700">
                  <div>
                    <div className="font-semibold">{b.batchCode} {b.subdivisionLabel && <span className="text-[11px] font-normal text-slate-500">({b.subdivisionLabel})</span>}</div>
                    <div className="text-[11px] text-slate-500">Stocked {formatDate(b.stockingDate)} · {formatNumber(b.stockingQty, 0)} {b.stockingUnit}</div>
                  </div>
                  <StatusBadge label={b.status} />
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-lagoon-950 dark:text-white">
            <Activity className="h-4 w-4 text-rose-600" /> Recent Observations ({linkedObs.length})
          </h3>
          {linkedObs.length === 0 ? (
            <p className="text-xs text-slate-500">No observations logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {linkedObs.slice(0, 6).map((o) => (
                <Link key={o.id} to={`/observations/${o.id}`} className="flex items-center justify-between py-2 hover:text-seagreen-700">
                  <div>
                    <div className="font-medium">{o.refId} · {formatDateTime(o.observedAt)}</div>
                    <div className="truncate text-[11px] text-slate-500">{o.observationNote}</div>
                  </div>
                  <StatusBadge label={o.exceptionFlag !== 'None' ? o.exceptionFlag : o.reviewStatus} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-lagoon-950 dark:text-white">
            <Scale className="h-4 w-4 text-lagoon-700" /> Harvest Lots ({linkedHarvests.length})
          </h3>
          {linkedHarvests.length === 0 ? (
            <p className="text-xs text-slate-500">No harvest lots logged on this pond yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {linkedHarvests.map((h) => (
                <Link key={h.id} to={`/harvests/${h.id}`} className="flex items-center justify-between py-2 hover:text-seagreen-700">
                  <div>
                    <div className="font-medium">{h.lotCode} — {h.grade}</div>
                    <div className="text-[11px] text-slate-500">{formatDate(h.harvestDate)} · {formatNumber(h.recordedWeight)} {h.weightUnit}</div>
                  </div>
                  <StatusBadge label={h.disposition} />
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      {pond.revisions.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold text-lagoon-950 dark:text-white">Revision History</h3>
          <ul className="space-y-1.5 text-xs">
            {pond.revisions.map((rev) => (
              <li key={rev.id} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>{rev.note} <span className="text-slate-400">by {rev.actorName}</span></span>
                <span className="text-[11px] text-slate-400">{formatDateTime(rev.timestamp)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
