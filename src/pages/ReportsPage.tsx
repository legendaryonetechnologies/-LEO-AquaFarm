import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { computeBatchReconciliation, computeFeedStock, computeSaleTotals } from '../lib/selectors';
import { exportRowsToCSV, exportRowsToExcel, exportTableToPDF } from '../lib/export';
import { canAccess } from '../lib/roles';
import { Button, Card, PageHeader, StatusBadge, inputCls } from '../components/ui/Primitives';

type ReportTab = 'profitability' | 'feed' | 'harvest' | 'observations' | 'sales';

export function ReportsPage() {
  const { data, addToast } = useAppStore();
  const [tab, setTab] = useState<ReportTab>('profitability');
  const [farmFilter, setFarmFilter] = useState('all');
  const currency = data.settings.businessProfile.currency;
  const canExport = canAccess(data.settings.activeRole, 'reports', 'export');

  const pondIds = useMemo(
    () => new Set(data.ponds.filter((p) => farmFilter === 'all' || p.farmId === farmFilter).map((p) => p.id)),
    [data.ponds, farmFilter]
  );

  const profitabilityRows = useMemo(
    () =>
      data.batches
        .filter((b) => !b.archived && pondIds.has(b.pondId))
        .map((b) => {
          const pond = data.ponds.find((p) => p.id === b.pondId);
          const recon = computeBatchReconciliation(b, data);
          return {
            id: b.id,
            Batch: b.batchCode,
            Pond: pond?.pondCode || '—',
            Species: b.speciesLabel,
            Status: b.status,
            HarvestKg: recon.totalHarvestWeight,
            FeedCost: recon.feedCost,
            OtherExpenses: recon.otherExpenses,
            NetSales: recon.netRevenue,
            Margin: recon.margin,
            MarginPct: recon.marginPercent,
          };
        }),
    [data, pondIds]
  );

  const feedRows = useMemo(
    () =>
      data.feedItems
        .filter((i) => !i.archived)
        .map((item) => {
          const s = computeFeedStock(item, data.feedTransactions);
          return {
            id: item.id,
            SKU: item.sku,
            Name: item.name,
            Unit: item.unit,
            SupplierLot: item.supplierLot,
            Received: item.openingStock + s.received,
            Issued: s.issued,
            Returned: s.returned,
            OnHand: s.onHand,
            StockValue: s.stockValue,
            Expiry: item.expiryDate,
            Status: s.derivedStatus,
          };
        }),
    [data.feedItems, data.feedTransactions]
  );

  const harvestRows = useMemo(
    () =>
      data.harvests
        .filter((h) => !h.archived && pondIds.has(h.pondId))
        .map((h) => {
          const batch = data.batches.find((b) => b.id === h.batchId);
          return {
            id: h.id,
            LotCode: h.lotCode,
            Batch: batch?.batchCode || '—',
            Date: h.harvestDate,
            Category: h.productCategory,
            Grade: h.grade,
            WeightKg: h.recordedWeight,
            Count: h.quantityCount,
            Disposition: h.disposition,
          };
        }),
    [data.harvests, data.batches, pondIds]
  );

  const obsRows = useMemo(
    () =>
      data.observations
        .filter((o) => !o.archived && pondIds.has(o.pondId))
        .map((o) => {
          const pond = data.ponds.find((p) => p.id === o.pondId);
          return {
            id: o.id,
            Ref: o.refId,
            Pond: pond?.pondCode || '—',
            DateTime: o.observedAt,
            Growth: `${o.growthValue} ${o.growthUnit}`,
            Exception: o.exceptionFlag,
            Review: o.reviewStatus,
            Note: o.observationNote,
          };
        }),
    [data.observations, data.ponds, pondIds]
  );

  const salesRows = useMemo(
    () =>
      data.sales
        .filter((s) => !s.archived)
        .map((s) => {
          const buyer = data.buyers.find((b) => b.id === s.buyerId);
          const t = computeSaleTotals(s);
          return {
            id: s.id,
            Invoice: s.invoiceNo,
            Date: s.saleDate,
            Buyer: buyer?.alias || '—',
            Weight: s.weight,
            Rate: s.rate,
            EffectiveNet: t.effectiveNet,
            Paid: t.totalPaid,
            BalanceDue: t.balanceDue,
            Status: t.derivedStatus,
          };
        }),
    [data.sales, data.buyers]
  );

  const handleExport = (kind: 'csv' | 'xlsx' | 'pdf') => {
    const scope = farmFilter === 'all' ? 'All Farms' : data.farms.find((f) => f.id === farmFilter)?.name || 'Filtered';
    let title = '';
    let rows: Record<string, unknown>[] = [];
    if (tab === 'profitability') {
      title = 'Batch Profitability & Cost Summary';
      rows = profitabilityRows.map(({ id: _id, ...rest }) => rest);
    } else if (tab === 'feed') {
      title = 'Feed & Supplies Stock Ledger';
      rows = feedRows.map(({ id: _id, ...rest }) => rest);
    } else if (tab === 'harvest') {
      title = 'Harvest Grading & Disposition Report';
      rows = harvestRows.map(({ id: _id, ...rest }) => rest);
    } else if (tab === 'observations') {
      title = 'Observation Logs & Exceptions Report';
      rows = obsRows.map(({ id: _id, ...rest }) => rest);
    } else {
      title = 'Buyer Sales & Receivables Report';
      rows = salesRows.map(({ id: _id, ...rest }) => rest);
    }

    const baseName = `leo-aquafarm-${tab}`;
    if (kind === 'csv') exportRowsToCSV(baseName, rows);
    else if (kind === 'xlsx') exportRowsToExcel(baseName, tab, rows);
    else {
      const cols = rows.length > 0 ? Object.keys(rows[0]) : ['Note'];
      const body = rows.map((r) => cols.map((c) => String(r[c] ?? '')));
      exportTableToPDF({
        title,
        subtitle: `Scope: ${scope} · Currency: ${currency} · Generated from local demo browser data`,
        filename: baseName,
        columns: cols,
        rows: body,
        profile: data.settings.businessProfile,
      });
    }
    addToast({ type: 'success', title: `Exported ${kind.toUpperCase()}`, description: `${rows.length} rows included.` });
  };

  const totalMargin = profitabilityRows.reduce((s, r) => s + r.Margin, 0);
  const totalSalesNet = salesRows.filter((s) => s.Status !== 'Reversed' && s.Status !== 'Voided' && s.Status !== 'Draft').reduce((s, r) => s + r.EffectiveNet, 0);
  const totalDue = salesRows.filter((s) => s.Status !== 'Reversed' && s.Status !== 'Voided' && s.Status !== 'Draft').reduce((s, r) => s + r.BalanceDue, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Filtered operational reports with matching CSV, Excel, PDF, and print outputs."
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <select value={farmFilter} onChange={(e) => setFarmFilter(e.target.value)} className={`${inputCls} w-auto py-1.5 text-xs`}>
              <option value="all">All Farm Sites</option>
              {data.farms.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.name}</option>)}
            </select>
            {canExport && (
              <>
                <Button size="sm" variant="outline" onClick={() => handleExport('csv')}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button size="sm" variant="outline" onClick={() => handleExport('xlsx')}><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</Button>
                <Button size="sm" variant="secondary" onClick={() => handleExport('pdf')}><FileText className="h-3.5 w-3.5" /> PDF</Button>
                <Button size="sm" variant="ghost" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
              </>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2 no-print">
        {[
          { key: 'profitability', label: 'Batch Profitability' },
          { key: 'feed', label: 'Feed Stock Ledger' },
          { key: 'harvest', label: 'Harvest & Grading' },
          { key: 'observations', label: 'Observation Exceptions' },
          { key: 'sales', label: 'Sales & Receivables' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as ReportTab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tab === t.key ? 'bg-lagoon-900 text-white' : 'bg-white border border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <Card className="p-4"><div className="text-xs text-slate-500">Filtered Total Batch Margin</div><div className={`mt-1 text-xl font-bold ${totalMargin >= 0 ? 'text-seagreen-700' : 'text-rose-600'}`}>{formatCurrency(totalMargin, currency)}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Net Posted Sales</div><div className="mt-1 text-xl font-bold text-lagoon-950 dark:text-white">{formatCurrency(totalSalesNet, currency)}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Outstanding Receivables</div><div className="mt-1 text-xl font-bold text-amber-700">{formatCurrency(totalDue, currency)}</div></Card>
      </div>

      {tab === 'profitability' && (
        <>
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold">Margin by Culture Batch ({currency})</h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitabilityRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="Batch" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0), currency)} />
                  <Bar dataKey="NetSales" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Margin" fill="#0a3656" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-4 py-3">Batch</th><th className="px-4 py-3">Pond</th><th className="px-4 py-3">Harvest (kg)</th>
                    <th className="px-4 py-3">Feed Cost</th><th className="px-4 py-3">Other Exp</th><th className="px-4 py-3">Net Sales</th><th className="px-4 py-3">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {profitabilityRows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-semibold"><Link to={`/batches/${r.id}`} className="text-lagoon-900 hover:underline dark:text-seagreen-300">{r.Batch}</Link></td>
                      <td className="px-4 py-2.5">{r.Pond}</td>
                      <td className="px-4 py-2.5">{formatNumber(r.HarvestKg)}</td>
                      <td className="px-4 py-2.5">{formatCurrency(r.FeedCost, currency)}</td>
                      <td className="px-4 py-2.5">{formatCurrency(r.OtherExpenses, currency)}</td>
                      <td className="px-4 py-2.5">{formatCurrency(r.NetSales, currency)}</td>
                      <td className={`px-4 py-2.5 font-bold ${r.Margin >= 0 ? 'text-seagreen-700' : 'text-rose-600'}`}>{formatCurrency(r.Margin, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {tab === 'feed' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500 dark:bg-slate-800">
                <tr><th className="px-4 py-3">SKU</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Received</th><th className="px-4 py-3">Issued</th><th className="px-4 py-3">Returned</th><th className="px-4 py-3">On Hand</th><th className="px-4 py-3">Value</th><th className="px-4 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {feedRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-semibold"><Link to={`/inventory/${r.id}`} className="hover:underline">{r.SKU}</Link></td>
                    <td className="px-4 py-2.5">{r.Name}</td>
                    <td className="px-4 py-2.5">{r.Received}</td>
                    <td className="px-4 py-2.5">{r.Issued}</td>
                    <td className="px-4 py-2.5">{r.Returned}</td>
                    <td className="px-4 py-2.5 font-bold">{r.OnHand} {r.Unit}</td>
                    <td className="px-4 py-2.5">{formatCurrency(r.StockValue, currency)}</td>
                    <td className="px-4 py-2.5"><StatusBadge label={r.Status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'harvest' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500 dark:bg-slate-800">
                <tr><th className="px-4 py-3">Lot</th><th className="px-4 py-3">Batch</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Grade</th><th className="px-4 py-3">Weight (kg)</th><th className="px-4 py-3">Count</th><th className="px-4 py-3">Disposition</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {harvestRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-semibold"><Link to={`/harvests/${r.id}`} className="hover:underline">{r.LotCode}</Link></td>
                    <td className="px-4 py-2.5">{r.Batch}</td>
                    <td className="px-4 py-2.5">{formatDate(r.Date)}</td>
                    <td className="px-4 py-2.5">{r.Grade}</td>
                    <td className="px-4 py-2.5 font-semibold">{formatNumber(r.WeightKg)}</td>
                    <td className="px-4 py-2.5">{formatNumber(r.Count, 0)}</td>
                    <td className="px-4 py-2.5"><StatusBadge label={r.Disposition} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'observations' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500 dark:bg-slate-800">
                <tr><th className="px-4 py-3">Ref</th><th className="px-4 py-3">Pond</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Growth</th><th className="px-4 py-3">Exception</th><th className="px-4 py-3">Review</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {obsRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-semibold"><Link to={`/observations/${r.id}`} className="hover:underline">{r.Ref}</Link></td>
                    <td className="px-4 py-2.5">{r.Pond}</td>
                    <td className="px-4 py-2.5">{r.DateTime.replace('T', ' ')}</td>
                    <td className="px-4 py-2.5">{r.Growth}</td>
                    <td className="px-4 py-2.5"><StatusBadge label={r.Exception} /></td>
                    <td className="px-4 py-2.5"><StatusBadge label={r.Review} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'sales' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500 dark:bg-slate-800">
                <tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Weight</th><th className="px-4 py-3">Net</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Due</th><th className="px-4 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {salesRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-semibold"><Link to={`/sales/${r.id}`} className="hover:underline">{r.Invoice}</Link></td>
                    <td className="px-4 py-2.5">{r.Buyer}</td>
                    <td className="px-4 py-2.5">{formatNumber(r.Weight)}</td>
                    <td className="px-4 py-2.5">{formatCurrency(r.EffectiveNet, currency)}</td>
                    <td className="px-4 py-2.5 text-seagreen-700">{formatCurrency(r.Paid, currency)}</td>
                    <td className="px-4 py-2.5 text-amber-700">{formatCurrency(r.BalanceDue, currency)}</td>
                    <td className="px-4 py-2.5"><StatusBadge label={r.Status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
