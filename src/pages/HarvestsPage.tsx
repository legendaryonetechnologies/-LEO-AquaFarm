import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Scale, Plus, LayoutGrid, List, ArrowLeft } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { HarvestDisposition } from '../types/domain';
import { harvestSchema } from '../lib/validation';
import { canAccess } from '../lib/roles';
import { formatDate, formatNumber, todayISO } from '../lib/format';
import { computeHarvestLotAllocation } from '../lib/selectors';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputCls,
} from '../components/ui/Primitives';

export function HarvestsPage() {
  const { id } = useParams();
  if (id) return <HarvestDetailView harvestId={id} />;
  return <HarvestsListView />;
}

function HarvestsListView() {
  const { data, createHarvest, addToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [dispFilter, setDispFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  const role = data.settings.activeRole;
  const canCreate = canAccess(role, 'harvests', 'create');
  const grades = data.dictionaries.filter((d) => d.category === 'grade' && d.active);
  const categories = data.dictionaries.filter((d) => d.category === 'productCategory' && d.active);
  const batches = data.batches.filter((b) => !b.archived && b.status !== 'Cancelled');

  const [form, setForm] = useState({
    lotCode: '',
    batchId: batches[0]?.id || '',
    harvestDate: todayISO(),
    productCategory: categories[0]?.label || 'Whole Fresh Shrimp',
    grade: grades[0]?.label || 'Grade A - Premium',
    recordedWeight: 250,
    weightUnit: 'kg',
    quantityCount: 10000,
    disposition: 'Accepted' as HarvestDisposition,
    acceptedRejectedNote: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      const presetBatch = searchParams.get('batchId');
      setForm((f) => ({ ...f, batchId: presetBatch || batches[0]?.id || '' }));
      setModalOpen(true);
      searchParams.delete('new');
      searchParams.delete('batchId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(
    () => data.harvests.filter((h) => !h.archived && (dispFilter === 'all' || h.disposition === dispFilter)),
    [data.harvests, dispFilter]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = harvestSchema.safeParse({
      ...form,
      recordedWeight: Number(form.recordedWeight),
      quantityCount: Number(form.quantityCount),
    });
    if (!parsed.success) {
      const m: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) m[String(i.path[0])] = i.message;
      });
      setErrors(m);
      return;
    }
    const res = createHarvest({
      ...parsed.data,
      acceptedRejectedNote: parsed.data.acceptedRejectedNote || '',
    });
    if (!res.ok) {
      setErrors({ lotCode: res.error || 'Error' });
      addToast({ type: 'error', title: 'Could not log harvest', description: res.error });
      return;
    }
    if (res.warning) {
      addToast({ type: 'warning', title: 'Harvest logged with count note', description: res.warning });
    } else {
      addToast({ type: 'success', title: `Harvest lot ${parsed.data.lotCode} logged` });
    }
    setModalOpen(false);
    setErrors({});
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Harvest & Grading"
        subtitle="Record partial harvest lots, grade dispositions, and reconcile counts against stocked batches."
        actions={
          <>
            <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button onClick={() => setViewMode('table')} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'table' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                <List className="h-3.5 w-3.5" /> Lots
              </button>
              <button onClick={() => setViewMode('board')} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'board' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                <LayoutGrid className="h-3.5 w-3.5" /> Grading Board
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Log Harvest Lot
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {['all', 'Accepted', 'Held', 'Reworked', 'Rejected'].map((d) => (
          <button
            key={d}
            onClick={() => setDispFilter(d)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${dispFilter === d ? 'bg-lagoon-900 text-white' : 'bg-white border border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {d === 'all' ? 'All Dispositions' : d}
          </button>
        ))}
      </div>

      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(['Accepted', 'Held', 'Reworked', 'Rejected'] as HarvestDisposition[]).map((col) => {
            const lots = data.harvests.filter((h) => !h.archived && h.disposition === col);
            return (
              <Card key={col} className="p-3.5 bg-slate-50/70 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <StatusBadge label={col} />
                  <span className="text-xs font-semibold text-slate-500">{lots.length}</span>
                </div>
                <div className="space-y-2.5">
                  {lots.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 py-6 text-center text-[11px] text-slate-400">Empty</div>
                  ) : (
                    lots.map((h) => {
                      const alloc = computeHarvestLotAllocation(h, data.sales);
                      const batch = data.batches.find((b) => b.id === h.batchId);
                      return (
                        <Link key={h.id} to={`/harvests/${h.id}`} className="block rounded-lg border border-slate-200 bg-white p-3 hover:border-seagreen-400 dark:border-slate-700 dark:bg-slate-800">
                          <div className="text-xs font-bold text-lagoon-950 dark:text-white">{h.lotCode}</div>
                          <div className="text-[11px] text-slate-500">{batch?.batchCode} · {h.grade}</div>
                          <div className="mt-2 flex items-center justify-between text-[11px] font-medium">
                            <span>{formatNumber(h.recordedWeight)} {h.weightUnit}</span>
                            {col === 'Accepted' && <span className="text-seagreen-600">Avail: {formatNumber(alloc.availableWeight)}</span>}
                          </div>
                        </Link>
                      );
                    })
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Scale className="h-6 w-6" />} title="No harvest lots found" description="Log a harvest lot to track grading and sales availability." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Lot Code</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Harvest Date</th>
                  <th className="px-4 py-3">Category / Grade</th>
                  <th className="px-4 py-3">Recorded Weight</th>
                  <th className="px-4 py-3">Count</th>
                  <th className="px-4 py-3">Available to Sell</th>
                  <th className="px-4 py-3">Disposition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((h) => {
                  const batch = data.batches.find((b) => b.id === h.batchId);
                  const alloc = computeHarvestLotAllocation(h, data.sales);
                  return (
                    <tr key={h.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <Link to={`/harvests/${h.id}`} className="font-semibold text-lagoon-900 hover:underline dark:text-seagreen-300">{h.lotCode}</Link>
                        <div className="text-[10px] font-mono text-slate-400">{h.refId}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{batch ? <Link to={`/batches/${batch.id}`} className="hover:underline">{batch.batchCode}</Link> : '—'}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{formatDate(h.harvestDate)}</td>
                      <td className="px-4 py-3 text-xs">
                        <div>{h.productCategory}</div>
                        <div className="text-[11px] text-slate-500">{h.grade}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">{formatNumber(h.recordedWeight)} {h.weightUnit}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{formatNumber(h.quantityCount, 0)}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap font-semibold text-seagreen-700 dark:text-seagreen-300">
                        {alloc.isSellable ? `${formatNumber(alloc.availableWeight)} ${h.weightUnit}` : '—'}
                      </td>
                      <td className="px-4 py-3"><StatusBadge label={h.disposition} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} title="Log Harvest Lot" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Harvest Lot Code" required error={errors.lotCode}>
              <input value={form.lotCode} onChange={(e) => setForm({ ...form, lotCode: e.target.value })} placeholder="e.g., LOT-NGP2-01A" className={inputCls} />
            </Field>
            <Field label="Culture Batch" required error={errors.batchId}>
              <select value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} className={inputCls}>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.batchCode} ({b.speciesLabel.split(' (')[0]})</option>)}
              </select>
            </Field>
            <Field label="Harvested Date" required>
              <input type="date" value={form.harvestDate} onChange={(e) => setForm({ ...form, harvestDate: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Product Category" required>
              <select value={form.productCategory} onChange={(e) => setForm({ ...form, productCategory: e.target.value })} className={inputCls}>
                {categories.map((c) => <option key={c.id} value={c.label}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="Grade" required>
              <select value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} className={inputCls}>
                {grades.map((g) => <option key={g.id} value={g.label}>{g.label}</option>)}
              </select>
            </Field>
            <Field label="Disposition" required>
              <select value={form.disposition} onChange={(e) => setForm({ ...form, disposition: e.target.value as HarvestDisposition })} className={inputCls}>
                <option value="Accepted">Accepted (Sellable)</option>
                <option value="Held">Held (Not Sellable)</option>
                <option value="Reworked">Reworked</option>
                <option value="Rejected">Rejected</option>
              </select>
            </Field>
            <Field label="Recorded Weight (kg)" required error={errors.recordedWeight}>
              <input type="number" step="0.1" min="0.1" value={form.recordedWeight} onChange={(e) => setForm({ ...form, recordedWeight: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Quantity Count (pcs)" required error={errors.quantityCount}>
              <input type="number" min="0" value={form.quantityCount} onChange={(e) => setForm({ ...form, quantityCount: Number(e.target.value) })} className={inputCls} />
            </Field>
          </div>
          <Field label="Accepted / Rejected Note">
            <textarea rows={2} value={form.acceptedRejectedNote} onChange={(e) => setForm({ ...form, acceptedRejectedNote: e.target.value })} className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Harvest Lot</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function HarvestDetailView({ harvestId }: { harvestId: string }) {
  const { data, updateHarvestDisposition, addToast } = useAppStore();
  const navigate = useNavigate();
  const lot = data.harvests.find((h) => h.id === harvestId);
  const [note, setNote] = useState(lot?.acceptedRejectedNote || '');
  if (!lot) return <EmptyState icon={<Scale className="h-6 w-6" />} title="Harvest lot not found" description="Record missing." action={<Button size="sm" onClick={() => navigate('/harvests')}>Back</Button>} />;

  const alloc = computeHarvestLotAllocation(lot, data.sales);
  const batch = data.batches.find((b) => b.id === lot.batchId);
  const canGrade = canAccess(data.settings.activeRole, 'harvests', 'grade');

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate('/harvests')}><ArrowLeft className="h-3.5 w-3.5" /> Harvest & Grading</Button>
      <PageHeader
        title={`Lot ${lot.lotCode}`}
        subtitle={`Ref: ${lot.refId} · Batch ${batch?.batchCode || '—'} · ${lot.grade}`}
        badge={<StatusBadge label={lot.disposition} />}
        actions={
          alloc.isSellable && alloc.availableWeight > 0 ? (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/sales?new=1&lotId=${lot.id}`)}>
              Create Sale from Lot
            </Button>
          ) : undefined
        }
      />
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="p-4"><div className="text-xs text-slate-500">Recorded Weight</div><div className="mt-1 text-xl font-bold">{formatNumber(lot.recordedWeight)} {lot.weightUnit}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Allocated / Sold</div><div className="mt-1 text-xl font-bold">{formatNumber(alloc.allocatedWeight)} {lot.weightUnit}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Available to Sell</div><div className="mt-1 text-xl font-bold text-seagreen-700">{formatNumber(alloc.availableWeight)} {lot.weightUnit}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Quantity Count</div><div className="mt-1 text-xl font-bold">{formatNumber(lot.quantityCount, 0)}</div></Card>
      </div>
      {canGrade && (
        <Card className="p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Update Grading Disposition</h3>
          <Field label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} /></Field>
          <div className="flex flex-wrap gap-2">
            {(['Accepted', 'Held', 'Reworked', 'Rejected'] as HarvestDisposition[]).map((d) => (
              <Button
                key={d}
                size="sm"
                variant={lot.disposition === d ? 'primary' : 'outline'}
                onClick={() => {
                  const res = updateHarvestDisposition(lot.id, d, note);
                  if (!res.ok) addToast({ type: 'error', title: 'Blocked', description: res.error });
                  else addToast({ type: 'success', title: `Lot moved to ${d}` });
                }}
              >
                {d}
              </Button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
