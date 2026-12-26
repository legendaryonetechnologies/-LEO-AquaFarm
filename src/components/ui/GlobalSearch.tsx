import { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Waves, Layers, Package, Activity, Scale, Receipt } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

interface SearchResult {
  id: string;
  label: string;
  sublabel: string;
  group: string;
  to: string;
  icon: React.ReactNode;
}

export function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const data = useAppStore((s) => s.data);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    const list: SearchResult[] = [];

    for (const p of data.ponds) {
      if (p.pondCode.toLowerCase().includes(q) || p.refId.toLowerCase().includes(q) || p.speciesCategory.toLowerCase().includes(q)) {
        list.push({ id: p.id, label: `${p.pondCode} (${p.refId})`, sublabel: `${p.speciesCategory} · ${p.status}`, group: 'Ponds', to: `/ponds/${p.id}`, icon: <Waves className="h-4 w-4 text-lagoon-600" /> });
      }
    }
    for (const b of data.batches) {
      if (b.batchCode.toLowerCase().includes(q) || b.refId.toLowerCase().includes(q) || b.speciesLabel.toLowerCase().includes(q)) {
        list.push({ id: b.id, label: `${b.batchCode} (${b.refId})`, sublabel: `${b.speciesLabel} · ${b.status}`, group: 'Batches', to: `/batches/${b.id}`, icon: <Layers className="h-4 w-4 text-seagreen-600" /> });
      }
    }
    for (const i of data.feedItems) {
      if (i.sku.toLowerCase().includes(q) || i.name.toLowerCase().includes(q) || i.supplierLot.toLowerCase().includes(q)) {
        list.push({ id: i.id, label: `${i.sku} — ${i.name}`, sublabel: `Lot ${i.supplierLot}`, group: 'Inventory', to: `/inventory/${i.id}`, icon: <Package className="h-4 w-4 text-amber-600" /> });
      }
    }
    for (const o of data.observations) {
      if (o.refId.toLowerCase().includes(q) || o.observationNote.toLowerCase().includes(q) || o.exceptionFlag.toLowerCase().includes(q)) {
        list.push({ id: o.id, label: `${o.refId} (${o.exceptionFlag})`, sublabel: o.observationNote.slice(0, 60), group: 'Observations', to: `/observations/${o.id}`, icon: <Activity className="h-4 w-4 text-rose-600" /> });
      }
    }
    for (const h of data.harvests) {
      if (h.lotCode.toLowerCase().includes(q) || h.refId.toLowerCase().includes(q) || h.grade.toLowerCase().includes(q)) {
        list.push({ id: h.id, label: `${h.lotCode} (${h.disposition})`, sublabel: `${h.recordedWeight} ${h.weightUnit} · ${h.grade}`, group: 'Harvests', to: `/harvests/${h.id}`, icon: <Scale className="h-4 w-4 text-lagoon-700" /> });
      }
    }
    for (const s of data.sales) {
      const buyer = data.buyers.find((b) => b.id === s.buyerId);
      if (s.invoiceNo.toLowerCase().includes(q) || s.refId.toLowerCase().includes(q) || (buyer?.alias.toLowerCase().includes(q) ?? false)) {
        list.push({ id: s.id, label: `${s.invoiceNo} (${s.status})`, sublabel: buyer?.alias || s.refId, group: 'Sales', to: `/sales/${s.id}`, icon: <Receipt className="h-4 w-4 text-seagreen-700" /> });
      }
    }

    return list.slice(0, 12);
  }, [query, data]);

  return (
    <div ref={wrapperRef} className="relative w-full max-w-md">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search ponds, batches, SKU, lots, invoices..."
          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-seagreen-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-seagreen-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </div>

      {open && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {results.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-slate-500">No records found matching “{query}”.</div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {results.map((r) => (
                <li key={`${r.group}-${r.id}`}>
                  <button
                    onClick={() => {
                      navigate(r.to);
                      setOpen(false);
                      setQuery('');
                    }}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-lagoon-50/70 dark:hover:bg-slate-800"
                  >
                    <div className="shrink-0">{r.icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">{r.label}</div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{r.sublabel}</div>
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {r.group}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
