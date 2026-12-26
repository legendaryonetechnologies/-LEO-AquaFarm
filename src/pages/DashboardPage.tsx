import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Waves,
  Layers,
  Package,
  AlertTriangle,
  Scale,
  Receipt,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { Card, PageHeader, StatusBadge, Button } from '../components/ui/Primitives';
import { formatCurrency, formatDateTime, formatNumber, todayISO } from '../lib/format';
import { computeFeedStock, computeSaleTotals, getActiveBatchesForPond } from '../lib/selectors';

const PIE_COLORS = ['#0d9488', '#1c709b', '#f59e0b', '#e11d48', '#64748b'];

export function DashboardPage() {
  const { data } = useAppStore();
  const navigate = useNavigate();
  const [farmFilter, setFarmFilter] = useState<string>('all');
  const currency = data.settings.businessProfile.currency;

  const filteredPonds = useMemo(
    () => data.ponds.filter((p) => !p.archived && (farmFilter === 'all' || p.farmId === farmFilter)),
    [data.ponds, farmFilter]
  );
  const filteredPondIds = useMemo(() => new Set(filteredPonds.map((p) => p.id)), [filteredPonds]);

  const filteredBatches = useMemo(
    () => data.batches.filter((b) => !b.archived && filteredPondIds.has(b.pondId)),
    [data.batches, filteredPondIds]
  );
  const filteredBatchIds = useMemo(() => new Set(filteredBatches.map((b) => b.id)), [filteredBatches]);

  const filteredHarvests = useMemo(
    () => data.harvests.filter((h) => !h.archived && filteredPondIds.has(h.pondId)),
    [data.harvests, filteredPondIds]
  );
  const filteredObservations = useMemo(
    () => data.observations.filter((o) => !o.archived && filteredPondIds.has(o.pondId)),
    [data.observations, filteredPondIds]
  );
  const filteredSales = useMemo(
    () =>
      data.sales.filter(
        (s) => !s.archived && s.status !== 'Voided' && s.status !== 'Reversed' && filteredBatchIds.has(s.batchId)
      ),
    [data.sales, filteredBatchIds]
  );

  // KPI calculations
  const pondsInUse = filteredPonds.filter((p) => p.status === 'Active').length;
  const activeBatches = filteredBatches.filter((b) => b.status === 'Active' || b.status === 'Partially Harvested');
  const totalStockingCount = activeBatches.reduce((sum, b) => sum + b.stockingQty, 0);
  const totalHarvestWeight = filteredHarvests.reduce((sum, h) => sum + h.recordedWeight, 0);
  const totalHarvestCount = filteredHarvests.reduce((sum, h) => sum + h.quantityCount, 0);

  const feedTxFiltered = data.feedTransactions.filter(
    (t) => t.status === 'Posted' && (!t.batchId || filteredBatchIds.has(t.batchId))
  );
  const feedIssuedCost = feedTxFiltered
    .filter((t) => t.type === 'Issue' && t.batchId && filteredBatchIds.has(t.batchId))
    .reduce((sum, t) => sum + t.quantity * t.unitCostSnapshot, 0) -
    feedTxFiltered
      .filter((t) => t.type === 'Return' && t.batchId && filteredBatchIds.has(t.batchId))
      .reduce((sum, t) => sum + t.quantity * t.unitCostSnapshot, 0);

  const otherExpenseTotal = data.batchExpenses
    .filter((e) => e.status === 'Posted' && filteredBatchIds.has(e.batchId))
    .reduce((sum, e) => sum + e.amount, 0);

  const totalSalesRevenue = filteredSales
    .filter((s) => s.status !== 'Draft')
    .reduce((sum, s) => sum + computeSaleTotals(s).effectiveNet, 0);

  const totalReceivables = filteredSales
    .filter((s) => s.status !== 'Draft')
    .reduce((sum, s) => sum + computeSaleTotals(s).balanceDue, 0);

  const pendingObsExceptions = filteredObservations.filter((o) => o.reviewStatus === 'Pending Review');
  const lowStockItems = data.feedItems.filter((item) => {
    if (item.archived) return false;
    const s = computeFeedStock(item, data.feedTransactions);
    return s.derivedStatus === 'Low Stock' || s.derivedStatus === 'Expired' || s.isExpiringSoon;
  });

  const overdueBatches = activeBatches.filter((b) => b.targetHarvestDate < todayISO());

  // Charts data
  const harvestByGrade = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of filteredHarvests) {
      map.set(h.grade, (map.get(h.grade) || 0) + h.recordedWeight);
    }
    return Array.from(map.entries()).map(([name, weight]) => ({ name, weight }));
  }, [filteredHarvests]);

  const batchFinancialChart = useMemo(() => {
    return filteredBatches
      .filter((b) => b.status !== 'Planned' && b.status !== 'Cancelled')
      .slice(0, 6)
      .map((b) => {
        const feedCost =
          data.feedTransactions
            .filter((t) => t.batchId === b.id && t.status === 'Posted' && t.type === 'Issue')
            .reduce((s, t) => s + t.quantity * t.unitCostSnapshot, 0) -
          data.feedTransactions
            .filter((t) => t.batchId === b.id && t.status === 'Posted' && t.type === 'Return')
            .reduce((s, t) => s + t.quantity * t.unitCostSnapshot, 0);
        const expCost = data.batchExpenses
          .filter((e) => e.batchId === b.id && e.status === 'Posted')
          .reduce((s, e) => s + e.amount, 0);
        const rev = data.sales
          .filter((s) => s.batchId === b.id && !s.archived && s.status !== 'Draft' && s.status !== 'Voided' && s.status !== 'Reversed')
          .reduce((s, inv) => s + computeSaleTotals(inv).effectiveNet, 0);
        return {
          name: b.batchCode,
          Cost: Math.round(Math.max(0, feedCost) + expCost),
          Sales: Math.round(rev),
        };
      });
  }, [filteredBatches, data.feedTransactions, data.batchExpenses, data.sales]);

  const feedStockSnapshot = useMemo(
    () =>
      data.feedItems
        .filter((i) => !i.archived)
        .slice(0, 6)
        .map((i) => {
          const s = computeFeedStock(i, data.feedTransactions);
          return { name: i.sku, OnHand: s.onHand, Reorder: i.reorderPoint, unit: i.unit };
        }),
    [data.feedItems, data.feedTransactions]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Dashboard"
        subtitle="Live summary derived from persisted ponds, batches, feed ledger, observations, harvests, and sales."
        badge={<StatusBadge label="Demo Session · Local Storage" tone="lagoon" />}
        actions={
          <>
            <select
              value={farmFilter}
              onChange={(e) => setFarmFilter(e.target.value)}
              aria-label="Filter by farm site"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All Farm Sites ({data.farms.length})</option>
              {data.farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name}
                </option>
              ))}
            </select>
            <Button size="sm" variant="secondary" onClick={() => navigate('/observations?new=1')}>
              <Plus className="h-3.5 w-3.5" /> Log Observation
            </Button>
            <Button size="sm" onClick={() => navigate('/batches?new=1')}>
              <Plus className="h-3.5 w-3.5" /> New Batch
            </Button>
          </>
        }
      />

      {/* Primary Workflow Quick Ribbon */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { step: '1. Ponds', label: 'Register Pond', to: '/ponds?new=1', icon: Waves },
          { step: '2. Stocking', label: 'Start Batch', to: '/batches?new=1', icon: Layers },
          { step: '3. Feed', label: 'Issue / Return', to: '/inventory?tx=1', icon: Package },
          { step: '4. Logs', label: 'Record Check', to: '/observations?new=1', icon: AlertTriangle },
          { step: '5. Harvest', label: 'Log & Grade Lot', to: '/harvests?new=1', icon: Scale },
          { step: '6. Sales', label: 'Invoice & Cost', to: '/sales?new=1', icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.step}
              to={item.to}
              className="group flex items-center gap-2.5 rounded-xl border border-lagoon-100 bg-lagoon-50/60 px-3 py-2.5 transition-all hover:border-seagreen-400 hover:bg-white dark:border-lagoon-800/60 dark:bg-lagoon-950/40 dark:hover:bg-slate-900"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lagoon-900 text-seagreen-300 group-hover:bg-seagreen-600 group-hover:text-white transition-colors">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-lagoon-600 dark:text-lagoon-300">{item.step}</div>
                <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{item.label}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Link to="/ponds" className="group">
          <Card className="p-4 transition-colors hover:border-seagreen-400">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Ponds in Use</span>
              <Waves className="h-4 w-4 text-lagoon-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-lagoon-950 dark:text-white">
              {pondsInUse} <span className="text-sm font-medium text-slate-400">/ {filteredPonds.length}</span>
            </div>
            <div className="mt-1 text-[11px] text-seagreen-600 group-hover:underline">View pond grid →</div>
          </Card>
        </Link>

        <Link to="/batches" className="group">
          <Card className="p-4 transition-colors hover:border-seagreen-400">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Active Stocking</span>
              <Layers className="h-4 w-4 text-seagreen-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-lagoon-950 dark:text-white">
              {formatNumber(totalStockingCount, 0)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{activeBatches.length} active batch(es)</div>
          </Card>
        </Link>

        <Link to="/harvests" className="group">
          <Card className="p-4 transition-colors hover:border-seagreen-400">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Harvest Logged</span>
              <Scale className="h-4 w-4 text-lagoon-700" />
            </div>
            <div className="mt-2 text-2xl font-bold text-lagoon-950 dark:text-white">
              {formatNumber(totalHarvestWeight, 0)} <span className="text-sm font-medium text-slate-400">kg</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{formatNumber(totalHarvestCount, 0)} count recorded</div>
          </Card>
        </Link>

        <Link to="/inventory" className="group">
          <Card className="p-4 transition-colors hover:border-seagreen-400">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Net Feed & Costs</span>
              <Package className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-xl font-bold text-lagoon-950 dark:text-white">
              {formatCurrency(Math.max(0, feedIssuedCost) + otherExpenseTotal, currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-600">{lowStockItems.length} stock/expiry alert(s)</div>
          </Card>
        </Link>

        <Link to="/observations?filter=pending" className="group">
          <Card className="p-4 transition-colors hover:border-rose-400">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Obs. Exceptions</span>
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
              {pendingObsExceptions.length}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Pending supervisor review</div>
          </Card>
        </Link>

        <Link to="/sales" className="group">
          <Card className="p-4 transition-colors hover:border-seagreen-400">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Posted Sales (Net)</span>
              <Receipt className="h-4 w-4 text-seagreen-700" />
            </div>
            <div className="mt-2 text-xl font-bold text-seagreen-700 dark:text-seagreen-300">
              {formatCurrency(totalSalesRevenue, currency)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Due: {formatCurrency(totalReceivables, currency)}</div>
          </Card>
        </Link>
      </div>

      {/* Pond Status Grid + Action Queue */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Pond Status Grid</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Click any pond cell to inspect linked batches, feed, observations, and harvests.</p>
            </div>
            <Link to="/ponds" className="inline-flex items-center gap-1 text-xs font-medium text-seagreen-700 hover:underline dark:text-seagreen-300">
              Open Registry <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filteredPonds.map((pond) => {
              const pondBatches = getActiveBatchesForPond(pond.id, data.batches);
              const obsAlert = data.observations.some(
                (o) => !o.archived && o.pondId === pond.id && o.reviewStatus === 'Pending Review'
              );
              const tileColor =
                pond.status === 'Active'
                  ? 'border-seagreen-300 bg-gradient-to-br from-lagoon-900 to-seagreen-700 text-white'
                  : pond.status === 'Fallow'
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100'
                    : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
              return (
                <button
                  key={pond.id}
                  onClick={() => navigate(`/ponds/${pond.id}`)}
                  className={`relative flex flex-col justify-between rounded-xl border p-3 text-left transition-transform hover:-translate-y-0.5 hover:shadow-md ${tileColor}`}
                >
                  {obsAlert && (
                    <span
                      title="Pending observation exception"
                      className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-white"
                    />
                  )}
                  <div>
                    <div className="text-xs font-bold tracking-wide">{pond.pondCode}</div>
                    <div className={`mt-0.5 truncate text-[10px] ${pond.status === 'Active' ? 'text-lagoon-200' : 'text-slate-500 dark:text-slate-400'}`}>
                      {pond.speciesCategory.split(' (')[0]}
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className={`text-[10px] ${pond.status === 'Active' ? 'text-seagreen-200' : 'text-slate-500 dark:text-slate-400'}`}>
                      {pondBatches.length > 0 ? `${pondBatches.length} active batch` : pond.status}
                    </div>
                    <div className={`text-[10px] font-medium ${pond.status === 'Active' ? 'text-white/90' : 'text-slate-700 dark:text-slate-300'}`}>
                      {pond.area} {pond.areaUnit}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Action Queue */}
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Priority Action Queue</h2>
            <StatusBadge
              label={`${pendingObsExceptions.length + lowStockItems.length + overdueBatches.length} items`}
              tone={pendingObsExceptions.length > 0 ? 'rose' : 'lagoon'}
            />
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {pendingObsExceptions.map((o) => (
              <Link
                key={o.id}
                to={`/observations/${o.id}`}
                className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-xs hover:bg-rose-100/70 dark:border-rose-900/50 dark:bg-rose-950/30"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <div className="min-w-0">
                  <div className="font-semibold text-rose-900 dark:text-rose-200">{o.refId} · Review Needed</div>
                  <div className="truncate text-[11px] text-rose-700 dark:text-rose-300">{o.exceptionSummary || o.observationNote}</div>
                </div>
              </Link>
            ))}
            {overdueBatches.map((b) => (
              <Link
                key={b.id}
                to={`/batches/${b.id}`}
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-xs hover:bg-amber-100/70 dark:border-amber-900/50 dark:bg-amber-950/30"
              >
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <div className="min-w-0">
                  <div className="font-semibold text-amber-900 dark:text-amber-200">{b.batchCode} · Past Target Date</div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-300">Target: {b.targetHarvestDate} ({b.status})</div>
                </div>
              </Link>
            ))}
            {lowStockItems.map((i) => {
              const s = computeFeedStock(i, data.feedTransactions);
              return (
                <Link
                  key={i.id}
                  to={`/inventory/${i.id}`}
                  className="flex items-start gap-2.5 rounded-lg border border-lagoon-200 bg-lagoon-50/70 p-2.5 text-xs hover:bg-lagoon-100/70 dark:border-lagoon-800 dark:bg-lagoon-950/40"
                >
                  <Package className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lagoon-700 dark:text-lagoon-300" />
                  <div className="min-w-0">
                    <div className="font-semibold text-lagoon-900 dark:text-lagoon-100">{i.sku} · {s.derivedStatus}</div>
                    <div className="text-[11px] text-lagoon-700 dark:text-lagoon-300">
                      On hand: {s.onHand} {i.unit} · Reorder: {i.reorderPoint}
                    </div>
                  </div>
                </Link>
              );
            })}
            {pendingObsExceptions.length === 0 && lowStockItems.length === 0 && overdueBatches.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-slate-500">
                <CheckCircle2 className="mb-2 h-6 w-6 text-seagreen-500" />
                No urgent queue items for this selection.
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Batch Cost vs Posted Sales ({currency})</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Net feed issued + posted expenses compared against net posted sales revenue.</p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-seagreen-700 hover:underline dark:text-seagreen-300">
              Full Report →
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={batchFinancialChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0), currency)} />
                <Bar dataKey="Cost" fill="#0f4968" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Sales" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Harvest Weight by Grade</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Distribution of recorded harvest lots (kg).</p>
          </div>
          <div className="h-52 w-full">
            {harvestByGrade.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No harvest lots for selected farm.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={harvestByGrade} dataKey="weight" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={3}>
                    {harvestByGrade.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => `${formatNumber(Number(val ?? 0))} kg`} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 space-y-1">
            {harvestByGrade.map((g, idx) => (
              <div key={g.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                  {g.name}
                </span>
                <span className="font-medium text-slate-800 dark:text-slate-100">{formatNumber(g.weight)} kg</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Feed Stock Levels + Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Feed & Supplies On-Hand vs Reorder Point</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Derived from opening stock and posted ledger transactions.</p>
            </div>
            <Link to="/inventory" className="text-xs font-medium text-seagreen-700 hover:underline dark:text-seagreen-300">
              Ledger →
            </Link>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={feedStockSnapshot} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="OnHand" fill="#0d9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Reorder" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-lagoon-950 dark:text-white">Recent Activity History</h2>
            <Link to="/settings?tab=audit" className="text-xs font-medium text-seagreen-700 hover:underline dark:text-seagreen-300">
              All Logs →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto pr-1">
            {data.auditLog.slice(0, 8).map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-800 dark:text-slate-100">{entry.summary}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {entry.actorName} · <span className="font-mono text-[10px]">{entry.entityRef}</span>
                  </div>
                </div>
                <div className="shrink-0 text-[10px] text-slate-400">{formatDateTime(entry.timestamp)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
