import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Users, Trash2, Plus, Euro, Home, BarChart3, Pencil, Printer, LayoutGrid, X } from "lucide-react";

type SplitType = "appartamento" | "abitante" | "piano";
type Tab = "condomini" | "spese" | "reparto";

interface Apartment {
  id: string;
  floor: number;
  unit: "A" | "B";
  defaultLabel: string;
  customName: string;
  inhabitants: number;
}

interface Expense {
  id: string;
  label: string;
  amount: string;
  splitType: SplitType;
  fixed: boolean;
  emoji: string;
}

type ActiveExpense = Expense & { parsed: number };
type ApartmentBreakdown = Apartment & { shares: { expense: ActiveExpense; amount: number }[]; total: number };

const DARK: React.CSSProperties = {
  "--background":        "#0C0C0C",
  "--foreground":        "#EDEAE3",
  "--card":              "#161616",
  "--card-foreground":   "#EDEAE3",
  "--primary":           "#CFC5A8",
  "--primary-foreground":"#0C0C0C",
  "--secondary":         "#1E1E1E",
  "--secondary-foreground":"#EDEAE3",
  "--muted":             "#1A1A1A",
  "--muted-foreground":  "#7A776F",
  "--accent":            "#B5451B",
  "--accent-foreground": "#FFFFFF",
  "--border":            "rgba(255,255,255,0.09)",
  "--input-background":  "#1E1E1E",
  "--ring":              "#CFC5A8",
  "--destructive":       "#C0392B",
} as React.CSSProperties;

const INITIAL_APARTMENTS: Apartment[] = [4, 3, 2, 1].flatMap((floor) =>
  (["A", "B"] as const).map((unit) => ({
    id: `${floor}${unit}`,
    floor,
    unit,
    defaultLabel: `Piano ${floor} — Int. ${unit}`,
    customName: "",
    inhabitants: 0,
  }))
);

const INITIAL_EXPENSES: Expense[] = [
  { id: "pulizie",     label: "Pulizie Scale",         amount: "", splitType: "appartamento", fixed: true, emoji: "🧹" },
  { id: "luce",        label: "Luce Scale",             amount: "", splitType: "appartamento", fixed: true, emoji: "💡" },
  { id: "luce-fissa",  label: "Luce Scale Costi Fissi", amount: "", splitType: "appartamento", fixed: true, emoji: "🔌" },
  { id: "acqua",       label: "Acqua",                  amount: "", splitType: "abitante",     fixed: true, emoji: "💧" },
  { id: "acqua-fissa", label: "Acqua Costi Fissi",      amount: "", splitType: "appartamento", fixed: true, emoji: "🚰" },
];

const STORAGE_KEY = "reparto-spese-dati";
const SPLIT_TYPES: SplitType[] = ["appartamento", "abitante", "piano"];

function loadStored(): { apartments: Apartment[]; expenses: Expense[] } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;

    let apartments: Apartment[] | null = null;
    if (Array.isArray(data.apartments)) {
      const stored = new Map<string, Partial<Apartment>>(data.apartments
        .filter((a: unknown): a is Apartment & Record<string, unknown> => !!a && typeof a === "object" && typeof (a as Apartment).id === "string")
        .map((a: Apartment) => [a.id, a]));
      // Merge with defaults so an old or partial save can never break the 8-apartment structure.
      apartments = INITIAL_APARTMENTS.map((base) => {
        const saved = stored.get(base.id);
        if (!saved) return base;
        return {
          ...base,
          customName: typeof saved.customName === "string" ? saved.customName : base.customName,
          inhabitants: typeof saved.inhabitants === "number" && Number.isFinite(saved.inhabitants) && saved.inhabitants >= 0
            ? Math.floor(saved.inhabitants)
            : base.inhabitants,
        };
      });
    }

    let expenses: Expense[] | null = null;
    if (Array.isArray(data.expenses)) {
      const parsed = data.expenses.filter((e: unknown): e is Expense =>
        !!e && typeof e === "object" &&
        typeof (e as Expense).id === "string" &&
        typeof (e as Expense).label === "string" &&
        typeof (e as Expense).amount === "string" &&
        SPLIT_TYPES.includes((e as Expense).splitType) &&
        typeof (e as Expense).fixed === "boolean" &&
        typeof (e as Expense).emoji === "string"
      );
      if (parsed.length > 0 || data.expenses.length === 0) expenses = parsed;
    }

    if (!apartments && !expenses) return null;
    return { apartments: apartments ?? INITIAL_APARTMENTS, expenses: expenses ?? INITIAL_EXPENSES };
  } catch {
    return null;
  }
}

const SPLIT_LABELS: Record<SplitType, { short: string; long: string; cls: string }> = {
  appartamento: { short: "+8 apt.", long: "Per Appartamento", cls: "border-blue-500/40 text-blue-400" },
  abitante:     { short: "+ ab.",   long: "Per Abitante",     cls: "border-emerald-500/40 text-emerald-400" },
  piano:        { short: "÷ piano", long: "Per Piano",        cls: "border-amber-500/40 text-amber-400" },
};

// 16px base + iOS safe areas so content clears notch and home indicator.
const CONTENT_PAD = {
  paddingInline: "max(16px, env(safe-area-inset-left))",
  paddingInlineEnd: "max(16px, env(safe-area-inset-right))",
};
const SCREEN_BOTTOM = "max(16px, env(safe-area-inset-bottom))";

const SUMMARY_TITLE = "Riepilogo per appartamento";
// Leave a small buffer inside the A4 landscape page with 9 mm margins.
const PRINT_WIDTH_MM = 277;
const PRINT_HEIGHT_MM = 190;
const PRINT_CSS = `
  #print-summary {
    display: none;
    width: ${PRINT_WIDTH_MM}mm;
    color: #111;
    background: #fff;
    line-height: 1.3;
  }

  /* Print header */
  #print-summary-header {
    margin-bottom: 10px;
    padding-bottom: 8px;
    border-bottom: 1.5px solid #1a1a1a;
  }
  #print-summary-header h1 {
    font-family: Georgia, serif;
    font-size: 20px;
    font-weight: 700;
    margin: 0 0 2px 0;
    color: #111;
  }
  /* Match the on-screen card order, using the width of the landscape sheet. */
  #print-cards-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }
  #print-cards-grid .pcard {
    border: 1px solid #bbb;
    padding: 12px 14px;
    background: #fff;
    page-break-inside: avoid;
  }
  #print-cards-grid .pcard-floor {
    font-family: monospace;
    font-size: 12px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #555;
    margin-bottom: 3px;
  }
  #print-cards-grid .pcard-name {
    font-family: Georgia, serif;
    font-size: 15px;
    font-weight: 700;
    color: #111;
    margin-bottom: 2px;
    overflow-wrap: anywhere;
  }
  #print-cards-grid .pcard-total {
    font-family: monospace;
    font-size: 18px;
    font-weight: 700;
    color: #111;
    margin: 5px 0 3px;
  }
  #print-cards-grid .pcard-meta {
    font-size: 12px;
    color: #555;
    margin-bottom: 6px;
    font-family: monospace;
  }
  #print-cards-grid .pcard-divider {
    border: none;
    border-top: 1px solid #ddd;
    margin: 6px 0;
  }
  #print-cards-grid .pcard-row {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font-size: 12px;
    margin-bottom: 3px;
    font-family: monospace;
  }
  #print-cards-grid .pcard-row-label { color: #555; overflow-wrap: anywhere; }
  #print-cards-grid .pcard-row-val   { color: #111; flex-shrink: 0; font-weight: 600; white-space: nowrap; }

  @page { margin: 9mm; size: A4 landscape; }
  @media print {
    html, body { margin: 0; padding: 0; background: #fff; }
    #condominio-app { display: block; height: auto; min-height: 0; background: #fff; }
    #condominio-app > .no-print, #condominio-app dialog { display: none !important; }
    #print-summary {
      display: block;
      margin-inline: auto;
      zoom: var(--print-scale, 1);
      break-inside: avoid;
    }
  }
  #print-summary[data-measuring] {
    display: block;
    position: absolute;
    inset: 0 auto auto 0;
    visibility: hidden;
    zoom: 1;
  }
`;

function fitPrintSummary(summary: HTMLElement) {
  summary.dataset.measuring = "";
  const { width, height } = summary.getBoundingClientRect();
  delete summary.dataset.measuring;

  if (width > 0 && height > 0) {
    const availableHeight = width * PRINT_HEIGHT_MM / PRINT_WIDTH_MM;
    summary.style.setProperty("--print-scale", String(Math.min(1, availableHeight / height)));
  }
}

function fmt(n: number) {
  return n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const repartoButton = "inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 border border-[#CFC5A8]/30 px-2 text-sm font-medium text-[#CFC5A8] hover:bg-[#CFC5A8]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CFC5A8] sm:px-3";

function PageRange({ label, size, count, page, onChange }: {
  label: string; size: number; count: number; page: number; onChange: (page: number) => void;
}) {
  return (
    <label className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-[#D0CCC2] sm:flex-none">
      <span>{label}</span>
      <select
        className="h-11 min-w-0 rounded border border-[#CFC5A8]/30 bg-[#1E1E1E] px-1 text-[#EDEAE3] focus-visible:outline-2 focus-visible:outline-[#CFC5A8]"
        value={page}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {Array.from({ length: Math.ceil(count / size) }, (_, index) => (
          <option key={index} value={index}>{index * size + 1}-{Math.min(count, (index + 1) * size)}/{count}</option>
        ))}
      </select>
    </label>
  );
}

function RepartoTable({ apartments, expenses, totalInhabitants, totalExpenses }: {
  apartments: ApartmentBreakdown[]; expenses: ActiveExpense[]; totalInhabitants: number; totalExpenses: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const [expensePage, setExpensePage] = useState(0);

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const measure = () => setSpace({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const compact = space.width < 540;
  const nameWidth = compact ? 68 : 156;
  const residentWidth = compact ? 28 : 44;
  const totalWidth = compact ? 58 : 100;
  const fixedWidth = nameWidth + residentWidth + totalWidth;
  const columns = compact ? Math.min(expenses.length, 2) : Math.max(1, Math.min(expenses.length, Math.floor((space.width - fixedWidth) / 94)));
  const pagedExpenses = columns < expenses.length;
  const currentExpensePage = Math.min(expensePage, Math.ceil(expenses.length / columns) - 1);
  const firstExpense = currentExpensePage * columns;
  const visibleExpenses = expenses.slice(firstExpense, firstExpense + columns);
  const visibleApartments = apartments;
  const money = "border-l border-white/10 px-1.5 text-right tabular-nums [overflow-wrap:anywhere]";
  const total = `${money} bg-[#CFC5A8]/5 font-semibold text-[#CFC5A8]`;

  return (
    <div ref={panel} className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border border-white/10">
        <table className="reparto-table w-full min-h-full table-fixed border-collapse text-sm leading-4">
          <caption className="sr-only">Quote per appartamento (euro)</caption>
          <colgroup>
            <col style={{ width: nameWidth }} />
            <col style={{ width: residentWidth }} />
            {visibleExpenses.map((expense) => <col key={expense.id} />)}
            <col style={{ width: totalWidth }} />
          </colgroup>
          <thead className="h-12 bg-[#1E1E1E] sm:h-14">
            <tr>
              <th scope="col" className="px-1.5 text-left font-medium"><abbr title="Appartamento" className="no-underline">{compact ? "App." : "Appartamento"}</abbr></th>
              <th scope="col" className="border-l border-white/10 text-center font-medium"><abbr title="Abitanti" className="no-underline">Ab.</abbr></th>
              {visibleExpenses.map((expense) => (
                <th key={expense.id} scope="col" className="border-l border-white/10 px-1.5 text-right font-medium">
                  <span className="line-clamp-2 [overflow-wrap:anywhere]" title={expense.label}>{expense.label}</span>
                  <span title={SPLIT_LABELS[expense.splitType].long} className={`inline-block whitespace-nowrap text-xs ${SPLIT_LABELS[expense.splitType].cls}`}>{SPLIT_LABELS[expense.splitType].short}</span>
                </th>
              ))}
              <th scope="col" className={total}>Totale</th>
            </tr>
          </thead>
          <tbody>
            {visibleApartments.map((apt, index) => (
              <tr key={apt.id} className={`h-10 border-t border-white/10 sm:h-12 ${index % 2 === 0 ? "bg-[#161616]" : "bg-[#0C0C0C]"}`}>
                <th scope="row" className="px-1.5 py-2 text-left font-medium" title={apt.customName.trim() || apt.defaultLabel}>
                  {apt.customName.trim() && <span className="block truncate">{apt.customName.trim()}</span>}
                  <span className="block text-sm text-[#B8B4AA]">{apt.floor}° · Int. {apt.unit}</span>
                </th>
                <td className="border-l border-white/10 px-0.5 py-2 text-center tabular-nums [overflow-wrap:anywhere]">{apt.inhabitants}</td>
                {apt.shares.slice(firstExpense, firstExpense + columns).map((share) => (
                  <td key={share.expense.id} className={money} title={`€ ${fmt(share.amount)}`}>{fmt(share.amount)}</td>
                ))}
                <td className={total} title={`€ ${fmt(apt.total)}`}>{fmt(apt.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="h-8 border-t border-[#CFC5A8]/30 bg-[#1E1E1E] font-semibold">
            <tr>
              <th scope="row" className="px-1.5 text-left">Totale €</th>
              <td className="border-l border-white/10 px-0.5 text-center tabular-nums [overflow-wrap:anywhere]">{totalInhabitants}</td>
              {visibleExpenses.map((expense) => <td key={expense.id} className={money} title={`€ ${fmt(expense.parsed)}`}>{fmt(expense.parsed)}</td>)}
              <td className={total} title={`€ ${fmt(totalExpenses)}`}>{fmt(totalExpenses)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {pagedExpenses && (
        <div className="flex h-11 shrink-0 items-center gap-2">
          <PageRange label="Voci" size={columns} count={expenses.length} page={currentExpensePage} onChange={setExpensePage} />
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>("condomini");
  const [apartments, setApartments] = useState<Apartment[]>(() => loadStored()?.apartments ?? INITIAL_APARTMENTS);
  const [expenses, setExpenses] = useState<Expense[]>(() => loadStored()?.expenses ?? INITIAL_EXPENSES);
  const [newLabel, setNewLabel] = useState("");
  const [newSplit, setNewSplit] = useState<SplitType>("appartamento");
  const [editingId, setEditingId] = useState<string | null>(null);
  const printSummaryRef = useRef<HTMLElement>(null);
  const summaryDialogRef = useRef<HTMLDialogElement>(null);

  const preparePrint = useCallback(() => {
    if (printSummaryRef.current) fitPrintSummary(printSummaryRef.current);
  }, []);

  useEffect(() => {
    window.addEventListener("beforeprint", preparePrint);
    return () => window.removeEventListener("beforeprint", preparePrint);
  }, [preparePrint]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ apartments, expenses }));
    } catch {
      // Storage unavailable (private mode, quota): the app keeps working without persistence.
    }
  }, [apartments, expenses]);

  const resetData = () => {
    if (!window.confirm("Azzera tutti i dati? Nominativi, abitanti e spese torneranno ai valori iniziali.")) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors: resetting in-memory state is enough.
    }
    setApartments(INITIAL_APARTMENTS);
    setExpenses(INITIAL_EXPENSES);
  };

  const totalInhabitants = useMemo(() => apartments.reduce((s, a) => s + a.inhabitants, 0), [apartments]);
  const totalFloorCoeff  = useMemo(() => apartments.reduce((s, a) => s + a.floor, 0), [apartments]);

  const activeExpenses = useMemo(
    () => expenses
      .map((e) => ({ ...e, parsed: parseFloat(e.amount.replace(",", ".")) }))
      .filter((e) => Number.isFinite(e.parsed) && e.parsed > 0),
    [expenses]
  );
  const totalExpenses = useMemo(() => activeExpenses.reduce((s, e) => s + e.parsed, 0), [activeExpenses]);

  const reparto = useMemo(() =>
    apartments.map((apt) => {
      const shares = activeExpenses.map((e) => {
        let amount = 0;
        if (e.splitType === "appartamento")      amount = e.parsed / 8;
        else if (e.splitType === "abitante")     amount = totalInhabitants > 0 ? (apt.inhabitants / totalInhabitants) * e.parsed : 0;
        else                                     amount = totalFloorCoeff  > 0 ? (apt.floor / totalFloorCoeff) * e.parsed : 0;
        return { expense: e, amount };
      });
      return { ...apt, shares, total: shares.reduce((s, x) => s + x.amount, 0) };
    }),
    [apartments, activeExpenses, totalInhabitants, totalFloorCoeff]
  );

  const displayName = (apt: Apartment) => apt.customName.trim() || apt.defaultLabel;

  const updateInhabitants = (id: string, delta: number) =>
    setApartments((p) => p.map((a) => a.id === id ? { ...a, inhabitants: Math.max(0, a.inhabitants + delta) } : a));

  const setInhabitants = (id: string, val: number) =>
    setApartments((p) => p.map((a) => a.id === id ? { ...a, inhabitants: Math.max(0, val) } : a));

  const setCustomName = (id: string, name: string) =>
    setApartments((p) => p.map((a) => a.id === id ? { ...a, customName: name } : a));

  const updateAmount = (id: string, value: string) =>
    setExpenses((p) => p.map((e) => e.id === id ? { ...e, amount: value } : e));

  const updateSplit = (id: string, splitType: SplitType) =>
    setExpenses((p) => p.map((e) => e.id === id ? { ...e, splitType } : e));

  const addExpense = () => {
    const label = newLabel.trim();
    if (!label) return;
    setExpenses((p) => [...p, { id: `c-${Date.now()}`, label, amount: "", splitType: newSplit, fixed: false, emoji: "📋" }]);
    setNewLabel("");
  };

  const removeExpense = (id: string) => setExpenses((p) => p.filter((e) => e.fixed || e.id !== id));

  const tabs: { id: Tab; num: string; label: string; icon: React.ReactNode }[] = [
    { id: "condomini", num: "01", label: "Condomini", icon: <Home size={14} /> },
    { id: "spese",     num: "02", label: "Spese",     icon: <Euro size={14} /> },
    { id: "reparto",   num: "03", label: "Reparto",   icon: <BarChart3 size={14} /> },
  ];

  const serif = { fontFamily: "'Playfair Display', Georgia, serif" };

  return (
    <div id="condominio-app" className={tab === "reparto" ? "flex h-dvh flex-col" : "min-h-dvh"} style={{ ...DARK, background: "#0C0C0C", color: "#EDEAE3" }}>
      <style>{PRINT_CSS}</style>

      {/* ── Header ─────────────────────────────────────────────── */}
      <header className={`no-print shrink-0 ${tab === "reparto" ? "[@media(max-height:600px)]:hidden" : ""}`} style={{ background: "#161616", borderBottom: "1px solid rgba(255,255,255,0.09)", paddingTop: tab === "reparto" ? "max(0px, env(safe-area-inset-top))" : undefined }}>
        <div className={`mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-x-4 gap-y-3 ${tab === "reparto" ? "px-3 py-3 sm:px-6" : "px-4 py-6 sm:px-6"}`} style={{ ...CONTENT_PAD, paddingTop: tab === "reparto" ? "max(12px, env(safe-area-inset-top))" : "max(24px, env(safe-area-inset-top))" }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: "0.2em", color: "#7A776F", textTransform: "uppercase", marginBottom: 6 }}>
              Gestione Spese Condominiali
            </p>
            <h1 style={{ ...serif, fontSize: "clamp(22px, 6vw, 30px)", fontWeight: 600, lineHeight: 1.2, color: "#EDEAE3" }}>Reparto Spese</h1>
            <p style={{ fontSize: 14, color: "#7A776F", marginTop: 6 }}>8 appartamenti · 4 piani · calcolo per tipologia</p>
          </div>
          <div style={{ flexShrink: 0 }}>
            <p style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: "0.15em", color: "#7A776F", textTransform: "uppercase" }}>Totale Spese</p>
            <p style={{ fontFamily: "monospace", fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, color: "#CFC5A8", marginTop: 2 }}>€ {fmt(totalExpenses)}</p>
            <p style={{ fontSize: 12, color: "#7A776F", marginTop: 2 }}>{totalInhabitants} {totalInhabitants === 1 ? "abitante" : "abitanti"} totali</p>
          </div>
        </div>
      </header>

      {/* ── Tabs ───────────────────────────────────────────────── */}
      <div className="no-print shrink-0" style={{ background: "#161616", borderBottom: "1px solid rgba(255,255,255,0.09)", position: "sticky", top: 0, zIndex: 20 }}>
        <div className={tab === "reparto" ? "mx-auto max-w-5xl px-2 sm:px-6" : "mx-auto max-w-5xl px-4 sm:px-6"} style={CONTENT_PAD}>
          <nav style={{ display: "flex" }}>
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? "page" : undefined}
                className={tab === "reparto" ? "flex flex-1 items-center justify-center min-h-11 px-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#CFC5A8] sm:flex-none sm:justify-start sm:px-5" : undefined}
                style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: tab === "reparto" ? undefined : "14px 20px", fontSize: 14,
                  borderBottom: `2px solid ${tab === t.id ? "#CFC5A8" : "transparent"}`,
                  color: tab === t.id ? "#CFC5A8" : "#7A776F",
                  fontWeight: tab === t.id ? 500 : 400,
                  background: "none", cursor: "pointer", transition: "color 0.15s",
                }}
              >
                <span className={tab === "reparto" ? "hidden sm:inline" : undefined} style={{ fontFamily: "monospace", fontSize: 10, opacity: 0.5 }}>{t.num}</span>
                {t.icon}
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* ── Content ────────────────────────────────────────────── */}
      <main className={`no-print mx-auto w-full min-w-0 ${tab === "reparto" ? "flex min-h-0 max-w-5xl flex-1 flex-col px-2 py-2 sm:px-6 sm:py-3" : "max-w-5xl px-4 py-8 sm:px-6"}`} style={tab === "reparto" ? CONTENT_PAD : { ...CONTENT_PAD, paddingBottom: SCREEN_BOTTOM }}>

        {/* ══ CONDOMINI ════════════════════════════════════════ */}
        {tab === "condomini" && (
          <div>
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ ...serif, fontSize: 20, fontWeight: 600, color: "#EDEAE3" }}>Configurazione Appartamenti</h2>
              <p style={{ fontSize: 14, color: "#7A776F", marginTop: 4 }}>
                Inserisci gli abitanti e il nome del condomino per ogni appartamento.
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
              {[4, 3, 2, 1].map((floor) => (
                <div key={floor}>
                  {/* Floor divider */}
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                    <span style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: "0.15em", color: "#7A776F", textTransform: "uppercase", flexShrink: 0 }}>
                      Piano {floor}
                    </span>
                    <div style={{ flex: 1, borderTop: "1px solid rgba(255,255,255,0.09)" }} />
                    <span style={{ fontFamily: "monospace", fontSize: 10, color: "rgba(122,119,111,0.5)", flexShrink: 0 }}>coeff. ×{floor}</span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 16 }} className="sm:gap-4 lg:gap-6">
                    {apartments.filter((a) => a.floor === floor).map((apt) => {
                      const pct = totalInhabitants > 0 ? (apt.inhabitants / totalInhabitants) * 100 : 0;
                      const isEditing = editingId === apt.id;
                      return (
                        <div key={apt.id} style={{ background: "#161616", border: "1px solid rgba(255,255,255,0.09)", padding: 16, transition: "border-color 0.15s" }} className="sm:p-5">
                          {/* Name row */}
                          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginBottom: 16 }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {isEditing ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={apt.customName}
                                  onChange={(e) => setCustomName(apt.id, e.target.value)}
                                  onBlur={() => setEditingId(null)}
                                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setEditingId(null); }}
                                  placeholder={apt.defaultLabel}
                                  style={{
                                    width: "100%", background: "#1E1E1E", border: "none",
                                    padding: "4px 8px", fontSize: 14, fontWeight: 500,
                                    color: "#EDEAE3", outline: "1px solid #CFC5A8", boxSizing: "border-box",
                                  }}
                                />
                              ) : (
                                <p style={{ fontWeight: 500, color: "#EDEAE3", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {displayName(apt)}
                                </p>
                              )}
                              <p style={{ fontFamily: "monospace", fontSize: 10, color: "#7A776F", marginTop: 2 }}>{apt.defaultLabel}</p>
                            </div>
                            <button
                              onClick={() => setEditingId(isEditing ? null : apt.id)}
                              title="Rinomina"
                              aria-label="Rinomina appartamento"
                              className="-m-1 min-h-11 min-w-11"
                              style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer", padding: 2, color: isEditing ? "#CFC5A8" : "rgba(122,119,111,0.4)", transition: "color 0.15s" }}
                            >
                              <Pencil size={16} />
                            </button>
                          </div>

                          {/* Stepper */}
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <button
                              onClick={() => updateInhabitants(apt.id, -1)}
                              disabled={apt.inhabitants === 0}
                              aria-label="Rimuovi abitante"
                              style={{ width: 44, height: 44, flexShrink: 0, border: "1px solid rgba(255,255,255,0.09)", background: "none", cursor: "pointer", fontFamily: "monospace", fontSize: 18, color: "#7A776F", display: "flex", alignItems: "center", justifyContent: "center", opacity: apt.inhabitants === 0 ? 0.2 : 1 }}
                            >−</button>
                            <div style={{ flex: 1, textAlign: "center" }}>
                              <input
                                type="number"
                                min={0}
                                value={apt.inhabitants}
                                onChange={(e) => setInhabitants(apt.id, parseInt(e.target.value) || 0)}
                                style={{ width: "100%", textAlign: "center", fontFamily: "monospace", fontSize: 30, fontWeight: 600, background: "none", border: "none", color: "#EDEAE3", outline: "none" }}
                              />
                              <p style={{ fontSize: 12, color: "#7A776F", margin: 0, marginTop: -4 }}>
                                {apt.inhabitants === 1 ? "abitante" : "abitanti"}
                              </p>
                            </div>
                            <button
                              onClick={() => updateInhabitants(apt.id, +1)}
                              aria-label="Aggiungi abitante"
                              style={{ width: 44, height: 44, flexShrink: 0, border: "1px solid rgba(255,255,255,0.09)", background: "none", cursor: "pointer", fontFamily: "monospace", fontSize: 18, color: "#7A776F", display: "flex", alignItems: "center", justifyContent: "center" }}
                            >+</button>
                          </div>

                          {/* Quota bar */}
                          {apt.inhabitants > 0 && (
                            <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.09)" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                                <span style={{ fontFamily: "monospace", fontSize: 10, color: "#7A776F", textTransform: "uppercase", letterSpacing: "0.1em" }}>Quota</span>
                                <span style={{ fontFamily: "monospace", fontSize: 11, color: "#CFC5A8", fontWeight: 500 }}>{pct.toFixed(1)}%</span>
                              </div>
                              <div style={{ height: 2, background: "#1A1A1A", overflow: "hidden" }}>
                                <div style={{ height: "100%", width: `${pct}%`, background: "#CFC5A8", transition: "width 0.3s" }} />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {totalInhabitants > 0 && (
              <div style={{ marginTop: 24, border: "1px solid rgba(207,197,168,0.2)", background: "rgba(207,197,168,0.05)", padding: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Users size={15} color="#CFC5A8" />
                  <span style={{ fontSize: 14, fontWeight: 500 }}>Totale condominio</span>
                </div>
                <span style={{ fontFamily: "monospace", fontWeight: 600, color: "#CFC5A8" }}>{totalInhabitants} abitanti</span>
              </div>
            )}

            <div style={{ marginTop: 12, border: "1px solid rgba(255,255,255,0.09)", background: "#1A1A1A", padding: 16 }}>
              <p style={{ fontFamily: "monospace", fontSize: 10, color: "#7A776F", textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 8 }}>Criteri di reparto</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 8 }}>
                <span className="border-blue-500/40 text-blue-400" style={{ padding: "3px 8px", border: "1px solid", fontFamily: "monospace", fontSize: 12 }}>Per Appartamento</span>
                <span className="border-emerald-500/40 text-emerald-400" style={{ padding: "3px 8px", border: "1px solid", fontFamily: "monospace", fontSize: 12 }}>Per Abitante</span>
                <span className="border-amber-500/40 text-amber-400" style={{ padding: "3px 8px", border: "1px solid", fontFamily: "monospace", fontSize: 12 }}>Per Piano</span>
              </div>
              <p style={{ fontSize: 12, color: "#7A776F" }}>
                <strong style={{ color: "#EDEAE3" }}>Per Appartamento</strong> — diviso in 8 parti uguali.{" "}
                <strong style={{ color: "#EDEAE3" }}>Per Abitante</strong> — proporzionale agli abitanti.{" "}
                <strong style={{ color: "#EDEAE3" }}>Per Piano</strong> — proporzionale al piano (coeff. 1–4).
              </p>
            </div>
          </div>
        )}

        {/* ══ SPESE ════════════════════════════════════════════ */}
        {tab === "spese" && (
          <div>
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ ...serif, fontSize: 20, fontWeight: 600, color: "#EDEAE3" }}>Spese Condominiali</h2>
              <p style={{ fontSize: 14, color: "#7A776F", marginTop: 4 }}>Inserisci gli importi e scegli il criterio di reparto per ogni voce.</p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {expenses.map((expense) => (
                <div key={expense.id} style={{ background: "#161616", border: "1px solid rgba(255,255,255,0.09)", padding: "12px 16px" }} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    <span style={{ fontSize: 20, flexShrink: 0 }}>{expense.emoji}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 500, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{expense.label}</p>
                      <p style={{ fontFamily: "monospace", fontSize: 10, color: "#7A776F", textTransform: "uppercase", letterSpacing: "0.1em", marginTop: 2 }}>
                        {expense.fixed ? "Voce fissa" : "Voce personalizzata"}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  {/* Split selector */}
                  <div style={{ position: "relative", flexShrink: 0 }}>
                    <select
                      value={expense.splitType}
                      onChange={(e) => updateSplit(expense.id, e.target.value as SplitType)}
                      className={`${SPLIT_LABELS[expense.splitType].cls} min-h-11`}
                      style={{ appearance: "none", paddingRight: 24, paddingLeft: 10, paddingTop: 8, paddingBottom: 8, background: "transparent", fontFamily: "monospace", fontSize: 12, cursor: "pointer", border: "1px solid" }}
                    >
                      <option value="appartamento" style={{ background: "#1E1E1E", color: "#EDEAE3" }}>Per Appartamento</option>
                      <option value="abitante"     style={{ background: "#1E1E1E", color: "#EDEAE3" }}>Per Abitante</option>
                      <option value="piano"        style={{ background: "#1E1E1E", color: "#EDEAE3" }}>Per Piano</option>
                    </select>
                    <span style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", fontSize: 10, pointerEvents: "none", opacity: 0.6 }}>▾</span>
                  </div>

                  {/* Amount */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
                    <span style={{ fontFamily: "monospace", fontSize: 14, color: "#7A776F" }}>€</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={expense.amount}
                      onChange={(e) => updateAmount(expense.id, e.target.value)}
                      placeholder="0,00"
                      className="min-h-11 flex-1"
                      style={{ width: "100%", textAlign: "right", fontFamily: "monospace", fontSize: 16, background: "#1E1E1E", border: "none", padding: "8px 12px", color: "#EDEAE3", outline: "none", minWidth: 0 }}
                    />
                  </div>

                  {!expense.fixed && (
                    <button onClick={() => removeExpense(expense.id)} aria-label="Elimina voce" className="min-h-11 min-w-11 -m-1" style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer", color: "rgba(122,119,111,0.4)", flexShrink: 0 }}>
                      <Trash2 size={16} />
                    </button>
                  )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add custom */}
            <div style={{ marginTop: 24, border: "1px dashed rgba(255,255,255,0.09)", padding: 20 }}>
              <p style={{ fontFamily: "monospace", fontSize: 10, color: "#7A776F", textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 12 }}>Aggiungi voce personalizzata</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addExpense()}
                  placeholder="Es. Manutenzione ascensore"
                  className="min-h-11 flex-[1_1_180px]"
                  style={{ background: "#1E1E1E", border: "none", padding: "10px 12px", fontSize: 16, color: "#EDEAE3", outline: "none" }}
                />
                <div style={{ position: "relative" }}>
                  <select
                    value={newSplit}
                    onChange={(e) => setNewSplit(e.target.value as SplitType)}
                    className="min-h-11"
                    style={{ appearance: "none", background: "#1E1E1E", border: "none", padding: "10px 32px 10px 12px", fontSize: 16, color: "#EDEAE3", cursor: "pointer" }}
                  >
                    <option value="appartamento">Per Appartamento</option>
                    <option value="abitante">Per Abitante</option>
                    <option value="piano">Per Piano</option>
                  </select>
                  <span style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", fontSize: 12, pointerEvents: "none", color: "#7A776F" }}>▾</span>
                </div>
                <button
                  onClick={addExpense}
                  disabled={!newLabel.trim()}
                  className="min-h-11 px-4"
                  style={{ background: "#CFC5A8", color: "#0C0C0C", fontSize: 14, fontWeight: 500, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, opacity: newLabel.trim() ? 1 : 0.4 }}
                >
                  <Plus size={13} /> Aggiungi
                </button>
              </div>
            </div>

            {totalExpenses > 0 && (
              <div style={{ marginTop: 24, background: "#161616", border: "1px solid rgba(255,255,255,0.09)", padding: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 14, color: "#7A776F" }}>Totale spese inserite</span>
                <span style={{ fontFamily: "monospace", fontSize: 20, fontWeight: 600 }}>€ {fmt(totalExpenses)}</span>
              </div>
            )}
          </div>
        )}

        {/* ══ REPARTO ══════════════════════════════════════════ */}
        {tab === "reparto" && (
          <section className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3" aria-labelledby="reparto-title">
            <div className="reparto-toolbar">
              <h2 id="reparto-title" className="min-w-0 text-xl font-semibold" style={serif}>Reparto Spese</h2>
              <div className="reparto-actions">
                <button type="button" className={repartoButton} aria-haspopup="dialog" aria-controls="summary-dialog" onClick={() => summaryDialogRef.current?.showModal()}>
                  <LayoutGrid size={16} aria-hidden="true" />
                  {SUMMARY_TITLE}
                </button>
                {totalExpenses > 0 && (
                  <button type="button" className={repartoButton} aria-label="Stampa riepilogo" title="Stampa riepilogo" onClick={() => { preparePrint(); window.print(); }}>
                    <Printer size={16} aria-hidden="true" />
                    <span className="hidden sm:inline">Stampa riepilogo</span>
                  </button>
                )}
              </div>
            </div>

            {totalExpenses === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 border border-dashed border-white/10 p-2 text-center text-sm text-[#B8B4AA]">
                <p>Nessuna spesa inserita ancora.</p>
                <button type="button" className={repartoButton} onClick={() => setTab("spese")}>
                  Inserisci le spese →
                </button>
              </div>
            ) : (
              <RepartoTable apartments={reparto} expenses={activeExpenses} totalInhabitants={totalInhabitants} totalExpenses={totalExpenses} />
            )}
            <dialog id="summary-dialog" ref={summaryDialogRef} aria-labelledby="summary-dialog-title" className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto overscroll-contain border border-[#CFC5A8]/30 bg-[#0C0C0C] p-3 text-[#EDEAE3] backdrop:bg-black/70 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 id="summary-dialog-title" className="text-lg font-semibold" style={serif}>{SUMMARY_TITLE}</h3>
                <form method="dialog">
                  <button type="submit" aria-label="Chiudi riepilogo" className={repartoButton}><X size={18} aria-hidden="true" /></button>
                </form>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {reparto.map((apt) => (
                  <article key={apt.id} className="min-w-0 border border-white/10 bg-[#161616] p-3 text-sm [overflow-wrap:anywhere]">
                    <p className="text-[#B8B4AA]">{apt.defaultLabel}</p>
                    {apt.customName.trim() && <h4 className="font-semibold">{apt.customName.trim()}</h4>}
                    <p className="mt-1 font-mono text-lg font-semibold">€ {fmt(apt.total)}</p>
                    <p className="text-[#B8B4AA]">{apt.inhabitants} {apt.inhabitants === 1 ? "abitante" : "abitanti"}</p>
                    {apt.total > 0 && (
                      <dl className="mt-2 grid gap-1">
                        {apt.shares.map((share) => (
                          <div key={share.expense.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] gap-2">
                            <dt className="text-[#B8B4AA]">{share.expense.label}</dt>
                            <dd className="text-right tabular-nums">€ {fmt(share.amount)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </article>
                ))}
              </div>
            </dialog>
          </section>
        )}
      </main>

      {/* ── Reset (discreet, bottom of the page) ────────────────── */}
      <div className="no-print mx-auto w-full max-w-5xl px-4 pb-4 pt-2 sm:px-6" style={{ ...CONTENT_PAD, paddingBottom: SCREEN_BOTTOM }}>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={resetData}
            style={{ fontFamily: "monospace", fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase", color: "#7A776F", background: "none", border: "1px solid rgba(255,255,255,0.09)", borderRadius: 6, padding: "6px 12px", cursor: "pointer" }}
          >
            Azzera dati
          </button>
        </div>
      </div>

      {/* ── Print-only summary (always in DOM, hidden on screen) ── */}
      <section id="print-summary" ref={printSummaryRef} aria-labelledby="print-summary-title">
        <div id="print-summary-header">
          <h1 id="print-summary-title">{SUMMARY_TITLE}</h1>
        </div>
        <div id="print-cards-grid">
          {[4, 3, 2, 1].flatMap((floor) =>
            reparto.filter((a) => a.floor === floor).map((apt) => (
              <div key={apt.id} className="pcard">
                <div className="pcard-floor">{apt.defaultLabel}</div>
                {apt.customName.trim() && <div className="pcard-name">{apt.customName.trim()}</div>}
                <div className="pcard-total">
                  {apt.total > 0 ? `€ ${fmt(apt.total)}` : "—"}
                </div>
                <div className="pcard-meta">
                  {apt.inhabitants} {apt.inhabitants === 1 ? "abitante" : "abitanti"} · Piano {apt.floor}
                </div>
                {apt.total > 0 && (
                  <>
                    <hr className="pcard-divider" />
                    {apt.shares.map((s) => (
                      <div key={s.expense.id} className="pcard-row">
                        <span className="pcard-row-label">{s.expense.emoji} {s.expense.label}</span>
                        <span className="pcard-row-val">€ {fmt(s.amount)}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
