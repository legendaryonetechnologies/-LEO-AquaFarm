import { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Package, Plus, ArrowLeftRight, Search, ArrowLeft, Undo2, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { FeedTxType } from '../types/domain';
import { feedItemSchema, feedTxSchema } from '../lib/validation';
import { canAccess } from '../lib/roles';
import { formatCurrency, formatDate, formatNumber, todayISO } from '../lib/format';
import { computeFeedStock, computeReturnableFeedQty } from '../lib/selectors';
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

export function InventoryPage() {
  const { id } = useParams();
  if (id) return <FeedItemDetailView itemId={id} />;
  return <InventoryListView />;
}

function InventoryListView() {
  const { data, createFeedItem, postFeedTransaction, reverseFeedTransaction, addToast } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'items' | 'ledger' | 'alerts'>('items');
  const [search, setSearch] = useState('');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const role = data.settings.activeRole;
  const canCreate = canAccess(role, 'inventory', 'create');
  const canIssue = canAccess(role, 'inventory', 'issue');
  const currency = data.settings.businessProfile.currency;

  const categories = data.dictionaries.filter((d) => d.category === 'feedCategory' && d.active);
  const units = data.dictionaries.filter((d) => d.category === 'stockUnit' && d.active);

  const [itemForm, setItemForm] = useState({
    sku: '',
    name: '',
    category: categories[0]?.label || 'Grower Pellet',
    unit: units[0]?.label || 'kg',
    supplierId: data.suppliers[0]?.id || '',
    supplierLot: '',
    openingStock: 0,
    reorderPoint: 100,
    unitCost: 85,
    expiryDate: '2027-06-30',
    holdStatus: 'Open' as 'Open' | 'Held' | 'Rejected',
    notes: '',
  });
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});

  const [txForm, setTxForm] = useState({
    itemId: data.feedItems[0]?.id || '',
    type: 'Issue' as FeedTxType,
    txDate: todayISO(),
    quantity: 50,
    batchId: data.batches.find((b) => b.status === 'Active' || b.status === 'Partially Harvested')?.id || '',
    supplierLot: '',
    reasonNote: '',
  });
  const [txError, setTxError] = useState('');

  useEffect(() => {
    if (searchParams.get('tx') === '1' && canIssue) {
      setTxModalOpen(true);
      searchParams.delete('tx');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enrichedItems = useMemo(
    () =>
      data.feedItems
        .filter((i) => !i.archived)
        .map((item) => ({ item, stats: computeFeedStock(item, data.feedTransactions) })),
    [data.feedItems, data.feedTransactions]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedItems.filter(({ item, stats }) => {
      if (tab === 'alerts' && !(stats.derivedStatus === 'Low Stock' || stats.derivedStatus === 'Expired' || stats.derivedStatus === 'Held' || stats.isExpiringSoon)) {
        return false;
      }
      if (!q) return true;
      return item.sku.toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || item.supplierLot.toLowerCase().includes(q);
    });
  }, [enrichedItems, search, tab]);

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.feedTransactions.filter((t) => {
      if (!q) return true;
      const item = data.feedItems.find((i) => i.id === t.itemId);
      const batch = data.batches.find((b) => b.id === t.batchId);
      return (
        t.refId.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        (item?.sku.toLowerCase().includes(q) ?? false) ||
        (batch?.batchCode.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data.feedTransactions, data.feedItems, data.batches, search]);

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = feedItemSchema.safeParse({
      ...itemForm,
      openingStock: Number(itemForm.openingStock),
      reorderPoint: Number(itemForm.reorderPoint),
      unitCost: Number(itemForm.unitCost),
    });
    if (!parsed.success) {
      const m: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) m[String(i.path[0])] = i.message;
      });
      setItemErrors(m);
      return;
    }
    const res = createFeedItem(parsed.data);
    if (!res.ok) {
      setItemErrors({ sku: res.error || 'Error' });
      addToast({ type: 'error', title: 'Could not add item', description: res.error });
      return;
    }
    addToast({ type: 'success', title: `Added SKU ${parsed.data.sku}` });
    setItemModalOpen(false);
    setItemErrors({});
  };

  const handlePostTx = (e: React.FormEvent) => {
    e.preventDefault();
    setTxError('');
    const parsed = feedTxSchema.safeParse({ ...txForm, quantity: Number(txForm.quantity) });
    if (!parsed.success) {
      setTxError(parsed.error.issues[0]?.message || 'Check form values.');
      return;
    }
    const res = postFeedTransaction({
      ...parsed.data,
      batchId: parsed.data.type === 'Issue' || parsed.data.type === 'Return' ? parsed.data.batchId : undefined,
    });
    if (!res.ok) {
      setTxError(res.error || 'Transaction failed.');
      return;
    }
    addToast({ type: 'success', title: `${parsed.data.type} posted successfully` });
    setTxModalOpen(false);
    setTxForm({ ...txForm, reasonNote: '' });
  };

  const selectedTxItem = data.feedItems.find((i) => i.id === txForm.itemId);
  const selectedTxStock = selectedTxItem ? computeFeedStock(selectedTxItem, data.feedTransactions) : null;
  const returnableQty =
    txForm.type === 'Return' && txForm.itemId && txForm.batchId
      ? computeReturnableFeedQty(txForm.itemId, txForm.batchId, data.feedTransactions)
      : null;

  const alertCount = enrichedItems.filter(
    ({ stats }) => stats.derivedStatus === 'Low Stock' || stats.derivedStatus === 'Expired' || stats.derivedStatus === 'Held' || stats.isExpiringSoon
  ).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Feed & Supplies Inventory"
        subtitle="Record receipts, batch issues, and returned feed with atomic ledger reconciliation. No dosing recommendations."
        actions={
          <>
            {canIssue && (
              <Button size="sm" variant="secondary" onClick={() => setTxModalOpen(true)}>
                <ArrowLeftRight className="h-3.5 w-3.5" /> Record Stock Movement
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => setItemModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add SKU
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
          <button onClick={() => setTab('items')} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'items' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Stock Items ({enrichedItems.length})
          </button>
          <button onClick={() => setTab('ledger')} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'ledger' ? 'bg-lagoon-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Transactions ({data.feedTransactions.length})
          </button>
          <button onClick={() => setTab('alerts')} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'alerts' ? 'bg-amber-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Low Stock / Expiry ({alertCount})
          </button>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU, lot, batch..." className={`${inputCls} pl-9 py-1.5`} />
        </div>
      </div>

      {tab === 'ledger' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTx.map((tx) => {
                  const item = data.feedItems.find((i) => i.id === tx.itemId);
                  const batch = data.batches.find((b) => b.id === tx.batchId);
                  return (
                    <tr key={tx.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{tx.refId}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">{formatDate(tx.txDate)}</td>
                      <td className="px-4 py-3"><StatusBadge label={tx.type} tone={tx.type === 'Issue' ? 'amber' : tx.type === 'Return' ? 'lagoon' : 'seagreen'} /></td>
                      <td className="px-4 py-3 text-xs font-medium">
                        {item ? <Link to={`/inventory/${item.id}`} className="text-lagoon-900 hover:underline dark:text-seagreen-300">{item.sku}</Link> : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">{tx.quantity} {item?.unit}</td>
                      <td className="px-4 py-3 text-xs">{batch ? <Link to={`/batches/${batch.id}`} className="hover:underline">{batch.batchCode}</Link> : '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[220px] truncate">{tx.reasonNote}</td>
                      <td className="px-4 py-3"><StatusBadge label={tx.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {canIssue && tx.status === 'Posted' && (
                          <button
                            onClick={() => {
                              setReverseTarget(tx.id);
                              setReverseReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            <Undo2 className="h-3 w-3" /> Reverse
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : filteredItems.length === 0 ? (
        <EmptyState icon={<Package className="h-6 w-6" />} title="No stock items match" description="Add a SKU or change the filter tab." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Supplier Lot</th>
                  <th className="px-4 py-3">Received</th>
                  <th className="px-4 py-3">Issued / Ret.</th>
                  <th className="px-4 py-3">On Hand</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map(({ item, stats }) => (
                  <tr key={item.id} className="hover:bg-lagoon-50/40 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <Link to={`/inventory/${item.id}`} className="font-semibold text-lagoon-900 hover:text-seagreen-600 dark:text-seagreen-300">
                        {item.sku}
                      </Link>
                      <div className="text-[10px] font-mono text-slate-400">{item.refId}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{item.name}</td>
                    <td className="px-4 py-3 text-xs">{item.unit}</td>
                    <td className="px-4 py-3 text-xs font-mono">{item.supplierLot}</td>
                    <td className="px-4 py-3 text-xs">{formatNumber(item.openingStock + stats.received)}</td>
                    <td className="px-4 py-3 text-xs">{formatNumber(stats.issued)} / {formatNumber(stats.returned)}</td>
                    <td className="px-4 py-3 text-xs font-bold">
                      {formatNumber(stats.onHand)}
                      <div className="text-[10px] font-normal text-slate-400">{formatCurrency(stats.stockValue, currency)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span className={stats.isExpired ? 'text-rose-600 font-semibold' : stats.isExpiringSoon ? 'text-amber-600 font-medium' : ''}>
                        {formatDate(item.expiryDate)}
                      </span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge label={stats.derivedStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Item Modal */}
      <Modal open={itemModalOpen} title="Add Feed / Supply SKU" onClose={() => setItemModalOpen(false)}>
        <form onSubmit={handleSaveItem} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="SKU" required error={itemErrors.sku}>
              <input value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} placeholder="e.g., FD-GRW-09" className={inputCls} />
            </Field>
            <Field label="Item Name" required error={itemErrors.name}>
              <input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} placeholder="Grower Pellet Label" className={inputCls} />
            </Field>
            <Field label="Category" required>
              <select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} className={inputCls}>
                {categories.map((c) => <option key={c.id} value={c.label}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="Unit" required>
              <select value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} className={inputCls}>
                {units.map((u) => <option key={u.id} value={u.label}>{u.label}</option>)}
              </select>
            </Field>
            <Field label="Supplier" required>
              <select value={itemForm.supplierId} onChange={(e) => setItemForm({ ...itemForm, supplierId: e.target.value })} className={inputCls}>
                {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Supplier Lot" required error={itemErrors.supplierLot}>
              <input value={itemForm.supplierLot} onChange={(e) => setItemForm({ ...itemForm, supplierLot: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Opening Stock" required error={itemErrors.openingStock}>
              <input type="number" min="0" value={itemForm.openingStock} onChange={(e) => setItemForm({ ...itemForm, openingStock: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Reorder Point" required error={itemErrors.reorderPoint}>
              <input type="number" min="0" value={itemForm.reorderPoint} onChange={(e) => setItemForm({ ...itemForm, reorderPoint: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label={`Unit Cost (${currency})`} required error={itemErrors.unitCost}>
              <input type="number" min="0" step="0.01" value={itemForm.unitCost} onChange={(e) => setItemForm({ ...itemForm, unitCost: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Expiry Date" required error={itemErrors.expiryDate}>
              <input type="date" value={itemForm.expiryDate} onChange={(e) => setItemForm({ ...itemForm, expiryDate: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setItemModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save SKU</Button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement Modal */}
      <Modal open={txModalOpen} title="Record Feed / Supply Movement" subtitle="Ledger postings update on-hand stock and batch feed costs atomically." onClose={() => setTxModalOpen(false)}>
        <form onSubmit={handlePostTx} className="space-y-4">
          {txError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {txError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Movement Type" required>
              <select value={txForm.type} onChange={(e) => setTxForm({ ...txForm, type: e.target.value as FeedTxType })} className={inputCls}>
                <option value="Issue">Issue to Batch</option>
                <option value="Return">Return from Batch</option>
                <option value="Receipt">Purchase Receipt</option>
                <option value="Adjustment">Manual Adjustment (±)</option>
              </select>
            </Field>
            <Field label="Date" required>
              <input type="date" value={txForm.txDate} onChange={(e) => setTxForm({ ...txForm, txDate: e.target.value })} className={inputCls} />
            </Field>
            <Field label="SKU / Item" required>
              <select value={txForm.itemId} onChange={(e) => setTxForm({ ...txForm, itemId: e.target.value })} className={inputCls}>
                {data.feedItems.filter((i) => !i.archived).map((i) => (
                  <option key={i.id} value={i.id}>{i.sku} — {i.name} ({i.holdStatus})</option>
                ))}
              </select>
              {selectedTxStock && (
                <div className="text-[11px] text-slate-500">Current on hand: <strong>{selectedTxStock.onHand} {selectedTxItem?.unit}</strong></div>
              )}
            </Field>
            <Field label={`Quantity (${selectedTxItem?.unit || ''})`} required hint={txForm.type === 'Adjustment' ? 'Use negative for stock deduction' : undefined}>
              <input type="number" step="0.01" value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: Number(e.target.value) })} className={inputCls} />
            </Field>
            {(txForm.type === 'Issue' || txForm.type === 'Return') && (
              <Field label="Linked Culture Batch" required>
                <select value={txForm.batchId} onChange={(e) => setTxForm({ ...txForm, batchId: e.target.value })} className={inputCls}>
                  <option value="">Select batch...</option>
                  {data.batches.filter((b) => !b.archived).map((b) => (
                    <option key={b.id} value={b.id}>{b.batchCode} ({b.status})</option>
                  ))}
                </select>
                {returnableQty !== null && (
                  <div className="text-[11px] text-lagoon-700">Max returnable from this batch: <strong>{returnableQty} {selectedTxItem?.unit}</strong></div>
                )}
              </Field>
            )}
          </div>
          <Field label="Reason / Reference Note" required>
            <input value={txForm.reasonNote} onChange={(e) => setTxForm({ ...txForm, reasonNote: e.target.value })} placeholder="e.g., Weekly issue slip #42" className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTxModalOpen(false)}>Cancel</Button>
            <Button type="submit">Post Transaction</Button>
          </div>
        </form>
      </Modal>

      {/* Reverse Dialog */}
      <Modal open={Boolean(reverseTarget)} title="Reverse Stock Transaction" onClose={() => setReverseTarget(null)} maxWidth="max-w-md">
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">Reversing keeps the historical transaction visible while neutralizing its effect on stock and batch costs.</p>
          <Field label="Reversal Reason" required>
            <input value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="e.g., Duplicate slip entered" className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setReverseTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!reverseReason.trim()}
              onClick={() => {
                if (!reverseTarget) return;
                const res = reverseFeedTransaction(reverseTarget, reverseReason.trim());
                if (!res.ok) addToast({ type: 'error', title: 'Reversal blocked', description: res.error });
                else addToast({ type: 'success', title: 'Transaction reversed' });
                setReverseTarget(null);
              }}
            >
              Confirm Reversal
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function FeedItemDetailView({ itemId }: { itemId: string }) {
  const { data } = useAppStore();
  const navigate = useNavigate();
  const item = data.feedItems.find((i) => i.id === itemId);
  if (!item) {
    return <EmptyState icon={<Package className="h-6 w-6" />} title="Item not found" description="SKU record not found." action={<Button size="sm" onClick={() => navigate('/inventory')}>Back</Button>} />;
  }
  const stats = computeFeedStock(item, data.feedTransactions);
  const txs = data.feedTransactions.filter((t) => t.itemId === item.id);
  const currency = data.settings.businessProfile.currency;

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate('/inventory')}>
        <ArrowLeft className="h-3.5 w-3.5" /> Inventory
      </Button>
      <PageHeader title={`${item.sku} — ${item.name}`} subtitle={`Ref: ${item.refId} · Lot ${item.supplierLot}`} badge={<StatusBadge label={stats.derivedStatus} />} />
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="p-4"><div className="text-xs text-slate-500">On Hand</div><div className="mt-1 text-xl font-bold">{stats.onHand} {item.unit}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Reorder Point</div><div className="mt-1 text-xl font-bold">{item.reorderPoint} {item.unit}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Unit Cost Snapshot</div><div className="mt-1 text-xl font-bold">{formatCurrency(item.unitCost, currency)}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Stock Value</div><div className="mt-1 text-xl font-bold text-seagreen-700">{formatCurrency(stats.stockValue, currency)}</div></Card>
      </div>
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Transaction Ledger ({txs.length})</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {txs.map((t) => (
            <div key={t.id} className="flex items-center justify-between py-2.5">
              <div>
                <div className="font-semibold">{t.type} · {t.quantity} {item.unit} <span className="font-mono text-[10px] text-slate-400">{t.refId}</span></div>
                <div className="text-slate-500">{formatDate(t.txDate)} · {t.reasonNote}</div>
              </div>
              <StatusBadge label={t.status} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
