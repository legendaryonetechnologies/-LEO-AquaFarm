import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Activity, Plus, LineChart as LineChartIcon, List, ArrowLeft, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { canAccess } from '../lib/roles';
import { formatDateTime, nowLocalDateTimeISO } from '../lib/format';
import type { ObservationReading } from '../types/domain';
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

export function ObservationsPage() {
  const { id } = useParams();
  if (id) return <ObservationDetailView obsId={id} />;
  return <ObservationsListView />;
}

function ObservationsListView() {
  const { data, createObservation, reviewObservation, addToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'table' | 'charts'>('table');
  const [filter, setFilter] = useState<string>(searchParams.get('filter') === 'pending' ? 'pending' : 'all');
  const [chartParamKey, setChartParamKey] = useState(data.waterParams[0]?.key || 'temp_label');
  const [modalOpen, setModalOpen] = useState(false);

  const role = data.settings.activeRole;
  const canCreate = canAccess(role, 'observations', 'create');
  const canReview = canAccess(role, 'observations', 'review');

  const activeParams = data.waterParams.filter((w) => w.active);
  const activeBatches = data.batches.filter((b) => !b.archived);

  const [form, setForm] = useState({
    batchId: activeBatches[0]?.id || '',
    observedAt: nowLocalDateTimeISO(),
    growthMetricLabel: 'Sample Avg Weight Label',
    growthValue: 18,
    growthUnit: 'g',
    observationNote: '',
    manualFlag: false,
    exceptionSummary: '',
    values: {} as Record<string, string>,
  });

  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      const presetPond = searchParams.get('pondId');
      const matchBatch = presetPond ? activeBatches.find((b) => b.pondId === presetPond) : activeBatches[0];
      setForm((f) => ({ ...f, batchId: matchBatch?.id || activeBatches[0]?.id || '', observedAt: nowLocalDateTimeISO() }));
      setModalOpen(true);
      searchParams.delete('new');
      searchParams.delete('pondId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    return data.observations.filter((o) => {
      if (o.archived) return false;
      if (filter === 'pending') return o.reviewStatus === 'Pending Review';
      if (filter === 'exceptions') return o.exceptionFlag !== 'None';
      if (filter === 'approved') return o.reviewStatus === 'Approved';
      return true;
    });
  }, [data.observations, filter]);

  const selectedParam = activeParams.find((p) => p.key === chartParamKey) || activeParams[0];
  const chartData = useMemo(() => {
    if (!selectedParam) return [];
    return [...data.observations]
      .filter((o) => !o.archived)
      .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
      .map((o) => {
        const r = o.readings.find((rd) => rd.paramKey === selectedParam.key);
        if (!r) return null;
        return {
          date: o.observedAt.slice(5, 10),
          ref: o.refId,
          value: r.value,
          breached: r.breached,
        };
      })
      .filter(Boolean);
  }, [data.observations, selectedParam]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const batch = data.batches.find((b) => b.id === form.batchId);
    if (!batch) {
      addToast({ type: 'error', title: 'Select a batch' });
      return;
    }
    if (!form.observationNote.trim()) {
      addToast({ type: 'error', title: 'Enter an observation note' });
      return;
    }

    const readings: ObservationReading[] = [];
    const breaches: string[] = [];
    for (const wp of activeParams) {
      const rawVal = form.values[wp.key];
      if (rawVal === undefined || rawVal === '') continue;
      const num = Number(rawVal);
      if (Number.isNaN(num)) continue;
      const belowMin = wp.minThreshold !== undefined && num < wp.minThreshold;
      const aboveMax = wp.maxThreshold !== undefined && num > wp.maxThreshold;
      const breached = belowMin || aboveMax;
      if (breached) {
        breaches.push(
          `${wp.label} (${num}) ${belowMin ? `below configured min (${wp.minThreshold})` : `above configured max (${wp.maxThreshold})`}`
        );
      }
      readings.push({
        paramKey: wp.key,
        label: wp.label,
        value: num,
        unit: wp.unit,
        minThreshold: wp.minThreshold,
        maxThreshold: wp.maxThreshold,
        breached,
      });
    }

    const exceptionFlag = breaches.length > 0 ? 'Threshold Exceeded' : form.manualFlag ? 'Manual Flag' : 'None';
    const res = createObservation({
      pondId: batch.pondId,
      batchId: batch.id,
      observedAt: form.observedAt,
      growthMetricLabel: form.growthMetricLabel,
      growthValue: Number(form.growthValue),
      growthUnit: form.growthUnit,
      readings,
      observationNote: form.observationNote.trim(),
      exceptionFlag,
      exceptionSummary: breaches.length > 0 ? breaches.join('; ') : form.exceptionSummary || undefined,
    });
    if (res.warning) {
      addToast({ type: 'warning', title: 'Observation logged with threshold flag', description: res.warning });
    } else {
      addToast({ type: 'success', title: 'Observation logged' });
    }
    setModalOpen(false);
    setForm({ ...form, observationNote: '', manualFlag: false, exceptionSummary: '', values: {} });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Observation Logs"
        subtitle="Plot manually recorded fictional metrics and flag operator-configured thresholds only. No water chemistry or treatment guidance."
        actions={
          <>
            <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button onClick={() => setViewMode('table')} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'table' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                <List className="h-3.5 w-3.5" /> Logs
              </button>
              <button onClick={() => setViewMode('charts')} className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'charts' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                <LineChartIcon className="h-3.5 w-3.5" /> Water-Log Charts
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Log Observation
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'all', label: 'All Logs' },
          { key: 'pending', label: `Pending Review (${data.observations.filter((o) => !o.archived && o.reviewStatus === 'Pending Review').length})` },
          { key: 'exceptions', label: 'Threshold / Manual Flags' },
          { key: 'approved', label: 'Approved' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setFilter(item.key)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              filter === item.key ? 'bg-lagoon-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {viewMode === 'charts' ? (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Manually Recorded Parameter Trend</h2>
              <p className="text-xs text-slate-500">Dashed lines show operator-configured demo threshold labels (editable in Settings).</p>
            </div>
            <select value={chartParamKey} onChange={(e) => setChartParamKey(e.target.value)} className={`${inputCls} w-auto py-1.5 text-xs`}>
              {activeParams.map((p) => (
                <option key={p.id} value={p.key}>{p.label} ({p.unit})</option>
              ))}
            </select>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 12, right: 18, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                <Tooltip />
                {selectedParam?.minThreshold !== undefined && (
                  <ReferenceLine y={selectedParam.minThreshold} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: `Min ${selectedParam.minThreshold}`, position: 'insideBottomRight', fontSize: 10, fill: '#b45309' }} />
                )}
                {selectedParam?.maxThreshold !== undefined && (
                  <ReferenceLine y={selectedParam.maxThreshold} stroke="#e11d48" strokeDasharray="4 4" label={{ value: `Max ${selectedParam.maxThreshold}`, position: 'insideTopRight', fontSize: 10, fill: '#be123c' }} />
                )}
                <Line type="monotone" dataKey="value" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4, fill: '#0a3656' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Activity className="h-6 w-6" />} title="No observations match" description="Log a new observation or switch filter." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Pond / Batch</th>
                  <th className="px-4 py-3">Date / Time</th>
                  <th className="px-4 py-3">Growth Metric</th>
                  <th className="px-4 py-3">Recorded Labels</th>
                  <th className="px-4 py-3">Exception</th>
                  <th className="px-4 py-3">Review</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((o) => {
                  const pond = data.ponds.find((p) => p.id === o.pondId);
                  const batch = data.batches.find((b) => b.id === o.batchId);
                  return (
                    <tr key={o.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs">
                        <Link to={`/observations/${o.id}`} className="font-semibold text-lagoon-900 hover:underline dark:text-seagreen-300">{o.refId}</Link>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium">{pond?.pondCode}</div>
                        <div className="text-[11px] text-slate-500">{batch?.batchCode}</div>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{formatDateTime(o.observedAt)}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{o.growthValue} {o.growthUnit}</td>
                      <td className="px-4 py-3 text-[11px]">
                        <div className="flex flex-wrap gap-1">
                          {o.readings.slice(0, 3).map((r) => (
                            <span key={r.paramKey} className={`rounded px-1.5 py-0.5 ${r.breached ? 'bg-rose-100 text-rose-800 font-semibold' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                              {r.label.replace('Recorded ', '').replace(' Label', '')}: {r.value}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge label={o.exceptionFlag} /></td>
                      <td className="px-4 py-3"><StatusBadge label={o.reviewStatus} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canReview && o.reviewStatus === 'Pending Review' && (
                          <div className="inline-flex gap-1">
                            <button
                              onClick={() => { reviewObservation(o.id, 'Approved', 'Approved from queue.'); addToast({ type: 'success', title: `Approved ${o.refId}` }); }}
                              className="rounded p-1 text-seagreen-600 hover:bg-seagreen-50"
                              title="Approve"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => { reviewObservation(o.id, 'Rejected', 'Rejected for manual check.'); addToast({ type: 'warning', title: `Rejected ${o.refId}` }); }}
                              className="rounded p-1 text-rose-600 hover:bg-rose-50"
                              title="Reject"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} title="Log Observation" subtitle="Manually entered fictional metrics. Threshold breaches are flagged automatically." onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Culture Batch" required>
              <select value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} className={inputCls}>
                {activeBatches.map((b) => {
                  const p = data.ponds.find((x) => x.id === b.pondId);
                  return <option key={b.id} value={b.id}>{b.batchCode} ({p?.pondCode})</option>;
                })}
              </select>
            </Field>
            <Field label="Date / Time" required>
              <input type="datetime-local" value={form.observedAt} onChange={(e) => setForm({ ...form, observedAt: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Growth Sample Metric" required>
              <input value={form.growthMetricLabel} onChange={(e) => setForm({ ...form, growthMetricLabel: e.target.value })} className={inputCls} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Value" required>
                <input type="number" step="0.1" min="0" value={form.growthValue} onChange={(e) => setForm({ ...form, growthValue: Number(e.target.value) })} className={inputCls} />
              </Field>
              <Field label="Unit" required>
                <input value={form.growthUnit} onChange={(e) => setForm({ ...form, growthUnit: e.target.value })} className={inputCls} />
              </Field>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="mb-2 text-xs font-semibold text-lagoon-950 dark:text-white">Recorded Parameter Labels (Optional)</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {activeParams.map((wp) => (
                <Field key={wp.id} label={`${wp.label} (${wp.unit})`} hint={`Range: ${wp.minThreshold ?? '—'}–${wp.maxThreshold ?? '—'}`}>
                  <input
                    type="number"
                    step="0.1"
                    value={form.values[wp.key] ?? ''}
                    onChange={(e) => setForm({ ...form, values: { ...form.values, [wp.key]: e.target.value } })}
                    className={inputCls}
                    placeholder="—"
                  />
                </Field>
              ))}
            </div>
          </div>

          <Field label="Observation Note" required>
            <textarea rows={2} value={form.observationNote} onChange={(e) => setForm({ ...form, observationNote: e.target.value })} placeholder="Manual observation record label..." className={inputCls} />
          </Field>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={form.manualFlag} onChange={(e) => setForm({ ...form, manualFlag: e.target.checked })} className="rounded" />
            Manually flag as exception for supervisor review
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Observation</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function ObservationDetailView({ obsId }: { obsId: string }) {
  const { data, reviewObservation, addToast } = useAppStore();
  const navigate = useNavigate();
  const [note, setNote] = useState('');
  const obs = data.observations.find((o) => o.id === obsId);
  if (!obs) return <EmptyState icon={<Activity className="h-6 w-6" />} title="Observation not found" description="Record not found." action={<Button size="sm" onClick={() => navigate('/observations')}>Back</Button>} />;

  const pond = data.ponds.find((p) => p.id === obs.pondId);
  const batch = data.batches.find((b) => b.id === obs.batchId);
  const canReview = canAccess(data.settings.activeRole, 'observations', 'review');

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate('/observations')}><ArrowLeft className="h-3.5 w-3.5" /> Observations</Button>
      <PageHeader
        title={`Observation ${obs.refId}`}
        subtitle={`Pond ${pond?.pondCode} · Batch ${batch?.batchCode} · ${formatDateTime(obs.observedAt)}`}
        badge={<><StatusBadge label={obs.exceptionFlag} /><StatusBadge label={obs.reviewStatus} /></>}
      />
      {obs.exceptionSummary && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {obs.exceptionSummary}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Recorded Values</h3>
          <div><span className="text-slate-500">{obs.growthMetricLabel}:</span> <strong>{obs.growthValue} {obs.growthUnit}</strong></div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {obs.readings.map((r) => (
              <div key={r.paramKey} className="flex items-center justify-between py-2">
                <span>{r.label} <span className="text-slate-400">({r.minThreshold ?? '—'}–{r.maxThreshold ?? '—'} {r.unit})</span></span>
                <span className={`font-semibold ${r.breached ? 'text-rose-600' : 'text-seagreen-700'}`}>{r.value} {r.unit} {r.breached ? '(Flagged)' : ''}</span>
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">{obs.observationNote}</div>
        </Card>
        <Card className="p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Review Action</h3>
          {obs.reviewStatus === 'Pending Review' && canReview ? (
            <>
              <Field label="Reviewer Note">
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="Optional review note..." />
              </Field>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => { reviewObservation(obs.id, 'Approved', note || 'Approved'); addToast({ type: 'success', title: 'Observation approved' }); }}>Approve</Button>
                <Button size="sm" variant="danger" onClick={() => { reviewObservation(obs.id, 'Rejected', note || 'Rejected'); addToast({ type: 'warning', title: 'Observation rejected' }); }}>Reject</Button>
              </div>
            </>
          ) : (
            <div className="text-slate-600 dark:text-slate-300">
              Status: <strong>{obs.reviewStatus}</strong>
              {obs.reviewedAt && <div className="mt-1">Reviewed on {formatDateTime(obs.reviewedAt)}</div>}
              {obs.reviewNote && <div className="mt-1 rounded bg-slate-50 p-2 dark:bg-slate-800">{obs.reviewNote}</div>}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
