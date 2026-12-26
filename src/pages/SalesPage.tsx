import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Receipt, Plus, ArrowLeft, Printer, Undo2, CreditCard } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { saleSchema } from '../lib/validation';
import { canAccess } from '../lib/roles';
import { formatCurrency, formatDate, formatNumber, todayISO } from '../lib/format';
import { computeBatchReconciliation, computeHarvestLotAllocation, computeSaleTotals } from '../lib/selectors';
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

export function SalesPage() {
  const { id } = useParams();
  if (id) return <SaleDetailView saleId={id} />;
  return <SalesListView />;
}

function SalesListView() {
  const { data, createSale, addBatchExpense, reverseBatchExpense, addToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'invoices' | 'costs'>('invoices');
  const [modalOpen, setModalOpen] = useState(false);
  const [expModalOpen, setExpModalOpen] = useState(false);

  const role = data.settings.activeRole;
  const canCreate = canAccess(role, 'sales', 'create');
  const currency = data.settings.businessProfile.currency;

  const acceptedLots = data.harvests
    .filter((h) => !h.archived && h.disposition === 'Accepted')
    .map((lot) => ({ lot, alloc: computeHarvestLotAllocation(lot, data.sales) }))
    .filter((x) => x.alloc.availableWeight > 0);

  const [form, setForm] = useState({
    invoiceNo: '',
    saleDate: todayISO(),
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    buyerId: data.buyers[0]?.id || '',
    harvestLotId: acceptedLots[0]?.lot.id || '',
    weight: 100,
    rate: 450,
    discountAmount: 0,
    notes: '',
    postImmediately: true,
  });
  const [error, setError] = useState('');

  const [expForm, setExpForm] = useState({
    batchId: data.batches[0]?.id || '',
    expenseDate: todayISO(),
    category: 'Labor Label' as const,
    description: '',
    amount: 5000,
  });

  useEffect(() => {
    if (searchParams.get('new') === '1' && canCreate) {
      const presetLot = searchParams.get('lotId');
      setForm((f) => ({
        ...f,
        invoiceNo: `LAF-${new Date().getFullYear().toString().slice(-2)}-${String(1010 + data.sales.length)}`,
        harvestLotId: presetLot || acceptedLots[0]?.lot.id || '',
      }));
      setModalOpen(true);
      searchParams.delete('new');
      searchParams.delete('lotId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveSale = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = saleSchema.safeParse({
      ...form,
      weight: Number(form.weight),
      rate: Number(form.rate),
      discountAmount: Number(form.discountAmount),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check form values.');
      return;
    }
    const res = createSale({ ...parsed.data, postImmediately: form.postImmediately });
    if (!res.ok) {
      setError(res.error || 'Could not create invoice.');
      return;
    }
    addToast({ type: 'success', title: `Invoice ${parsed.data.invoiceNo} created` });
    setModalOpen(false);
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.description.trim() || Number(expForm.amount) <= 0) {
      addToast({ type: 'error', title: 'Enter description and positive amount' });
      return;
    }
    addBatchExpense({ ...expForm, amount: Number(expForm.amount) });
    addToast({ type: 'success', title: 'Batch expense recorded' });
    setExpModalOpen(false);
    setExpForm({ ...expForm, description: '' });
  };

  const batchRows = useMemo(
    () =>
      data.batches
        .filter((b) => !b.archived)
        .map((batch) => ({ batch, recon: computeBatchReconciliation(batch, data) })),
    [data]
  );

  const selectedLot = data.harvests.find((h) => h.id === form.harvestLotId);
  const selectedLotAvail = selectedLot ? computeHarvestLotAllocation(selectedLot, data.sales).availableWeight : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Buyer Sales & Batch Costs"
        subtitle="Allocate accepted harvest lots, record demo payments/returns, and aggregate seasonal batch profitability."
        actions={
          <>
            {canCreate && (
              <>
                <Button size="sm" variant="outline" onClick={() => setExpModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Batch Expense
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      invoiceNo: `LAF-${new Date().getFullYear().toString().slice(-2)}-${String(1010 + data.sales.length)}`,
                      harvestLotId: acceptedLots[0]?.lot.id || '',
                    }));
                    setError('');
                    setModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> New Sale Invoice
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
        <button onClick={() => setTab('invoices')} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'invoices' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
          Sales Invoices ({data.sales.length})
        </button>
        <button onClick={() => setTab('costs')} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'costs' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
          Batch Costs & Margin ({batchRows.length})
        </button>
      </div>

      {tab === 'invoices' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Buyer Alias</th>
                  <th className="px-4 py-3">Harvest Lot</th>
                  <th className="px-4 py-3">Weight / Rate</th>
                  <th className="px-4 py-3">Net Amount</th>
                  <th className="px-4 py-3">Paid / Due</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.sales.map((s) => {
                  const buyer = data.buyers.find((b) => b.id === s.buyerId);
                  const lot = data.harvests.find((h) => h.id === s.harvestLotId);
                  const totals = computeSaleTotals(s);
                  return (
                    <tr key={s.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <Link to={`/sales/${s.id}`} className="font-semibold text-lagoon-900 hover:underline dark:text-seagreen-300">{s.invoiceNo}</Link>
                        <div className="text-[10px] text-slate-400">{formatDate(s.saleDate)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{buyer?.alias.replace(' (Fictional)', '') || '—'}</td>
                      <td className="px-4 py-3 text-xs">{lot ? <Link to={`/harvests/${lot.id}`} className="hover:underline">{lot.lotCode}</Link> : '—'}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {formatNumber(s.weight)} {s.weightUnit} @ {formatCurrency(s.rate, currency)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">{formatCurrency(totals.effectiveNet, currency)}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <div className="text-seagreen-700">{formatCurrency(totals.totalPaid, currency)}</div>
                        {totals.balanceDue > 0 && s.status !== 'Voided' && s.status !== 'Reversed' && (
                          <div className="text-[10px] text-amber-600">Due: {formatCurrency(totals.balanceDue, currency)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3"><StatusBadge label={totals.derivedStatus} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Batch</th>
                    <th className="px-4 py-3">Feed Cost (Net)</th>
                    <th className="px-4 py-3">Other Expenses</th>
                    <th className="px-4 py-3">Total Cost</th>
                    <th className="px-4 py-3">Net Sales Revenue</th>
                    <th className="px-4 py-3">Recorded Margin</th>
                    <th className="px-4 py-3">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {batchRows.map(({ batch, recon }) => (
                    <tr key={batch.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <Link to={`/batches/${batch.id}`} className="font-semibold text-lagoon-900 hover:underline dark:text-seagreen-300">{batch.batchCode}</Link>
                        <div className="text-[10px] text-slate-400">{batch.status}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{formatCurrency(recon.feedCost, currency)}</td>
                      <td className="px-4 py-3 text-xs">{formatCurrency(recon.otherExpenses, currency)}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{formatCurrency(recon.totalCost, currency)}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-lagoon-800 dark:text-lagoon-200">{formatCurrency(recon.netRevenue, currency)}</td>
                      <td className={`px-4 py-3 text-xs font-bold ${recon.margin >= 0 ? 'text-seagreen-700' : 'text-rose-600'}`}>
                        {formatCurrency(recon.margin, currency)}
                      </td>
                      <td className="px-4 py-3 text-xs">{recon.marginPercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold">Manual Batch Expenses ({data.batchExpenses.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.batchExpenses.map((e) => {
                const batch = data.batches.find((b) => b.id === e.batchId);
                return (
                  <div key={e.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold">{e.category}</span> — {e.description} <span className="text-slate-400">({batch?.batchCode})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{formatCurrency(e.amount, currency)}</span>
                      <StatusBadge label={e.status} />
                      {canCreate && e.status === 'Posted' && (
                        <button onClick={() => { reverseBatchExpense(e.id); addToast({ type: 'info', title: 'Expense reversed' }); }} className="text-rose-600 hover:underline">
                          Reverse
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Create Sale Modal */}
      <Modal open={modalOpen} title="Create Buyer Sale Invoice" subtitle="Allocates weight atomically from an Accepted harvest lot." onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSaveSale} className="space-y-4">
          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Invoice No" required><input value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} className={inputCls} /></Field>
            <Field label="Buyer Alias" required>
              <select value={form.buyerId} onChange={(e) => setForm({ ...form, buyerId: e.target.value })} className={inputCls}>
                {data.buyers.map((b) => <option key={b.id} value={b.id}>{b.alias}</option>)}
              </select>
            </Field>
            <Field label="Accepted Harvest Lot" required>
              <select value={form.harvestLotId} onChange={(e) => setForm({ ...form, harvestLotId: e.target.value })} className={inputCls}>
                {acceptedLots.map(({ lot, alloc }) => (
                  <option key={lot.id} value={lot.id}>{lot.lotCode} — Avail: {alloc.availableWeight} {lot.weightUnit}</option>
                ))}
              </select>
              <div className="text-[11px] text-slate-500">Available: <strong>{selectedLotAvail} {selectedLot?.weightUnit || 'kg'}</strong></div>
            </Field>
            <Field label="Weight" required>
              <input type="number" step="0.1" min="0.1" value={form.weight} onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label={`Rate (${currency}/unit)`} required>
              <input type="number" step="0.5" min="0" value={form.rate} onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label={`Discount (${currency})`}>
              <input type="number" min="0" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Sale Date" required><input type="date" value={form.saleDate} onChange={(e) => setForm({ ...form, saleDate: e.target.value })} className={inputCls} /></Field>
            <Field label="Due Date" required><input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className={inputCls} /></Field>
          </div>
          <div className="rounded-lg bg-lagoon-50 px-3 py-2 text-xs text-lagoon-900 dark:bg-lagoon-950/60 dark:text-lagoon-200">
            Estimated Net Total: <strong>{formatCurrency(Math.max(0, Number(form.weight) * Number(form.rate) - Number(form.discountAmount)), currency)}</strong>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={form.postImmediately} onChange={(e) => setForm({ ...form, postImmediately: e.target.checked })} className="rounded" />
            Post immediately (otherwise save as Draft)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Add Batch Expense Modal */}
      <Modal open={expModalOpen} title="Add Batch Expense" onClose={() => setExpModalOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleAddExpense} className="space-y-4">
          <Field label="Batch" required>
            <select value={expForm.batchId} onChange={(e) => setExpForm({ ...expForm, batchId: e.target.value })} className={inputCls}>
              {data.batches.filter((b) => !b.archived).map((b) => <option key={b.id} value={b.id}>{b.batchCode}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" required><input type="date" value={expForm.expenseDate} onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })} className={inputCls} /></Field>
            <Field label={`Amount (${currency})`} required><input type="number" min="1" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })} className={inputCls} /></Field>
          </div>
          <Field label="Category" required>
            <select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value as typeof expForm.category })} className={inputCls}>
              <option value="Seed / Stocking">Seed / Stocking</option>
              <option value="Labor Label">Labor Label</option>
              <option value="Power / Fuel Label">Power / Fuel Label</option>
              <option value="Transport Label">Transport Label</option>
              <option value="Packaging Label">Packaging Label</option>
              <option value="Other Expense">Other Expense</option>
            </select>
          </Field>
          <Field label="Description" required><input value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} className={inputCls} /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setExpModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SaleDetailView({ saleId }: { saleId: string }) {
  const { data, postSale, recordSalePayment, recordSaleReturn, reverseSale, addToast } = useAppStore();
  const navigate = useNavigate();
  const sale = data.sales.find((s) => s.id === saleId);
  const [payOpen, setPayOpen] = useState(false);
  const [retOpen, setRetOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(0);
  const [retWeight, setRetWeight] = useState(10);
  const [retAmount, setRetAmount] = useState(0);
  const [note, setNote] = useState('');

  if (!sale) return <EmptyState icon={<Receipt className="h-6 w-6" />} title="Invoice not found" description="Record missing." action={<Button size="sm" onClick={() => navigate('/sales')}>Back</Button>} />;

  const buyer = data.buyers.find((b) => b.id === sale.buyerId);
  const lot = data.harvests.find((h) => h.id === sale.harvestLotId);
  const totals = computeSaleTotals(sale);
  const currency = data.settings.businessProfile.currency;
  const profile = data.settings.businessProfile;
  const canPost = canAccess(data.settings.activeRole, 'sales', 'post');
  const canReverse = canAccess(data.settings.activeRole, 'sales', 'reverse');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between no-print">
        <Button variant="ghost" size="sm" onClick={() => navigate('/sales')}><ArrowLeft className="h-3.5 w-3.5" /> Sales</Button>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print Invoice</Button>
          {canPost && sale.status === 'Draft' && (
            <Button size="sm" variant="secondary" onClick={() => { postSale(sale.id); addToast({ type: 'success', title: 'Invoice posted' }); }}>Post Invoice</Button>
          )}
          {canPost && totals.balanceDue > 0 && sale.status !== 'Draft' && sale.status !== 'Reversed' && (
            <Button size="sm" onClick={() => { setPayAmount(totals.balanceDue); setPayOpen(true); }}><CreditCard className="h-3.5 w-3.5" /> Record Demo Payment</Button>
          )}
          {canPost && sale.status !== 'Draft' && sale.status !== 'Reversed' && (
            <Button size="sm" variant="outline" onClick={() => { setRetAmount(Math.round(retWeight * sale.rate)); setRetOpen(true); }}>Record Return</Button>
          )}
          {canReverse && sale.status !== 'Reversed' && sale.status !== 'Voided' && (
            <Button size="sm" variant="danger" onClick={() => { reverseSale(sale.id, 'Manual demo reversal'); addToast({ type: 'warning', title: 'Invoice reversed' }); }}>
              <Undo2 className="h-3.5 w-3.5" /> Reverse
            </Button>
          )}
        </div>
      </div>

      {/* Printable Invoice Card */}
      <Card className="p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-700">
          <div>
            <div className="text-lg font-bold text-lagoon-950 dark:text-white">{profile.productName}</div>
            <div className="text-xs font-medium text-seagreen-700">{profile.farmOrgName}</div>
            <div className="mt-1 text-[11px] text-slate-500">{profile.addressLabel} · {profile.phoneLabel}</div>
            <div className="text-[11px] text-slate-400">Powered by {profile.companyName}</div>
          </div>
          <div className="text-right">
            <div className="text-xl font-bold text-lagoon-950 dark:text-white">{sale.invoiceNo}</div>
            <div className="mt-1"><StatusBadge label={totals.derivedStatus} /></div>
            <div className="mt-1 text-xs text-slate-500">Sale Date: {formatDate(sale.saleDate)} · Due: {formatDate(sale.dueDate)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-400">Buyer Alias</div>
            <div className="mt-0.5 text-sm font-semibold">{buyer?.alias}</div>
            <div className="text-slate-500">{buyer?.locationLabel} · {buyer?.contactLabel}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-[10px] font-semibold uppercase text-slate-400">Harvest Lot Reference</div>
            <div className="mt-0.5 text-sm font-semibold">{lot?.lotCode}</div>
            <div className="text-slate-500">{lot?.grade} · {lot?.productCategory}</div>
          </div>
        </div>

        <table className="w-full text-sm border-t border-b border-slate-200 dark:border-slate-700">
          <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="px-3 py-2 text-left">Description</th>
              <th className="px-3 py-2 text-right">Weight</th>
              <th className="px-3 py-2 text-right">Rate</th>
              <th className="px-3 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-3 py-3 text-xs">{lot?.productCategory} — {lot?.grade} (Lot {lot?.lotCode})</td>
              <td className="px-3 py-3 text-right text-xs">{formatNumber(sale.weight)} {sale.weightUnit}</td>
              <td className="px-3 py-3 text-right text-xs">{formatCurrency(sale.rate, currency)}</td>
              <td className="px-3 py-3 text-right text-xs font-semibold">{formatCurrency(sale.grossAmount, currency)}</td>
            </tr>
          </tbody>
        </table>

        <div className="ml-auto max-w-xs space-y-1.5 text-xs">
          <div className="flex justify-between"><span className="text-slate-500">Gross Amount</span><span>{formatCurrency(sale.grossAmount, currency)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Discount</span><span>-{formatCurrency(sale.discountAmount, currency)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Return Credits</span><span>-{formatCurrency(totals.totalReturnedAmount, currency)}</span></div>
          <div className="flex justify-between border-t pt-1.5 font-bold text-sm"><span>Effective Net</span><span>{formatCurrency(totals.effectiveNet, currency)}</span></div>
          <div className="flex justify-between text-seagreen-700"><span>Demo Payments Recorded</span><span>{formatCurrency(totals.totalPaid, currency)}</span></div>
          <div className="flex justify-between font-bold text-amber-700"><span>Balance Due</span><span>{formatCurrency(totals.balanceDue, currency)}</span></div>
        </div>

        <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-400 dark:border-slate-700">
          {profile.invoiceFooterNote}
        </div>
      </Card>

      <Modal open={payOpen} title="Record Demo Payment" subtitle="Local browser demonstration entry only — no real payment processed." onClose={() => setPayOpen(false)} maxWidth="max-w-md">
        <div className="space-y-3">
          <Field label={`Amount (${currency})`} required>
            <input type="number" step="0.01" min="0.01" max={totals.balanceDue} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className={inputCls} />
          </Field>
          <Field label="Reference Note">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="DEMO-UTR-..." className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              const res = recordSalePayment(sale.id, { date: todayISO(), amount: Number(payAmount), methodLabel: 'Bank Transfer Label (Demo)', referenceNote: note || 'DEMO-PAY' });
              if (!res.ok) addToast({ type: 'error', title: 'Error', description: res.error });
              else { addToast({ type: 'success', title: 'Demo payment recorded' }); setPayOpen(false); setNote(''); }
            }}>Save Payment</Button>
          </div>
        </div>
      </Modal>

      <Modal open={retOpen} title="Record Return Credit" onClose={() => setRetOpen(false)} maxWidth="max-w-md">
        <div className="space-y-3">
          <Field label={`Returned Weight (${sale.weightUnit})`} required>
            <input type="number" min="0.1" step="0.1" value={retWeight} onChange={(e) => { setRetWeight(Number(e.target.value)); setRetAmount(Math.round(Number(e.target.value) * sale.rate)); }} className={inputCls} />
          </Field>
          <Field label={`Credit Amount (${currency})`} required>
            <input type="number" min="0.01" step="0.01" value={retAmount} onChange={(e) => setRetAmount(Number(e.target.value))} className={inputCls} />
          </Field>
          <Field label="Reason" required>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Weight variance / credit note" className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRetOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              const res = recordSaleReturn(sale.id, { date: todayISO(), weight: Number(retWeight), amount: Number(retAmount), reasonNote: note || 'Return credit', restockToLot: false });
              if (!res.ok) addToast({ type: 'error', title: 'Error', description: res.error });
              else { addToast({ type: 'success', title: 'Return credit recorded' }); setRetOpen(false); setNote(''); }
            }}>Save Return</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
