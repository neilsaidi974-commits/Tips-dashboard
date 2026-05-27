const { useState, useMemo, useRef, useEffect } = React;

// ----------------------------------------------------------------------
// Constants
// ----------------------------------------------------------------------
const RATE_COMMIS = 0.03;
const RATE_BAR = 0.01;

const DAYS_FR_LONG = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const DAYS_FR_SHORT = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const MONTHS_FR_SHORT = ["jan", "fév", "mar", "avr", "mai", "jui", "jul", "aoû", "sep", "oct", "nov", "déc"];
const MONTHS_FR_LONG  = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

// ----------------------------------------------------------------------
// Supabase
// ----------------------------------------------------------------------
const SUPABASE_URL      = "https://zwmzrjecwyeesfojjfdh.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp3bXpyamVjd3llZXNmb2pqZmRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4OTYzMjYsImV4cCI6MjA5NTQ3MjMyNn0.6WZFOis9ncCniY7WzN4THO51qQmoboYynMoA23SWHZQ";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const rowToService = (row) => ({
  id:       row.id,
  date:     row.date,
  preTax:   row.pre_tax,
  tipsCC:   row.tips_cc,
  tipsCash: row.tips_cash,
  note:     row.note || "",
});

const serviceToRow = (s) => ({
  id:        s.id,
  date:      s.date,
  pre_tax:   s.preTax,
  tips_cc:   s.tipsCC,
  tips_cash: s.tipsCash,
  note:      s.note,
});

// ----------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------
const fmt = (n, decimals = 2) => {
  if (n === null || n === undefined || isNaN(n)) return "—";
  const sign = n < 0 ? "−" : "";
  const abs = Math.abs(n);
  const fixed = abs.toFixed(decimals);
  const [whole, dec] = fixed.split(".");
  const withSep = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return dec ? `${sign}${withSep},${dec}` : `${sign}${withSep}`;
};

const fmtInt = (n) => fmt(n, 0);

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const parseDate = (iso) => new Date(iso + "T00:00:00");

const isoFromDate = (d) => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const deriveService = (s) => {
  const preTax = +s.preTax || 0;
  const tipsCC = +s.tipsCC || 0;
  const tipsCash = +s.tipsCash || 0;
  const outCommis = preTax * RATE_COMMIS;
  const outBar = preTax * RATE_BAR;
  const totalOut = outCommis + outBar;
  const net = tipsCC + tipsCash - totalOut;
  const netCC = tipsCC - totalOut;
  return { ...s, preTax, tipsCC, tipsCash, outCommis, outBar, totalOut, net, netCC };
};

// Sun(0)/Mon(1)/Tue(2) → "ven" (transferred on Friday)
// Wed(3)/Thu(4)/Fri(5)/Sat(6) → "mar" (transferred on Tuesday)
const transferBucket = (iso) => {
  const wd = parseDate(iso).getDay();
  return wd <= 2 ? "ven" : "mar";
};

// Returns Monday of week containing date d
const mondayOf = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  x.setDate(x.getDate() - ((day + 6) % 7));
  return x;
};

const weekKey = (d) => isoFromDate(mondayOf(d));

const isoWeekNo = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() + 4 - (x.getDay() || 7));
  const yearStart = new Date(x.getFullYear(), 0, 1);
  return Math.ceil(((x - yearStart) / 86400000 + 1) / 7);
};

const weekRange = (mondayISO) => {
  const mon = parseDate(mondayISO);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const sameMonth = mon.getMonth() === sun.getMonth();
  const monLabel = sameMonth ? `${mon.getDate()}` : `${mon.getDate()} ${MONTHS_FR_SHORT[mon.getMonth()]}`;
  return `${monLabel}–${sun.getDate()} ${MONTHS_FR_SHORT[sun.getMonth()]}`;
};

const serviceTint = (s) => {
  const wd = parseDate(s.date).getDay();
  if (wd === 0 || wd === 6) return "weekend"; // Sun, Sat
  if (wd === 5) return "projet";              // Friday
  if (wd === 1 || wd === 2) return "obligation";
  return "rythme";                            // Wed, Thu
};


// ----------------------------------------------------------------------
// Top bar
// ----------------------------------------------------------------------
function TopBar({ tab, setTab, weekNetTotal }) {
  const today = new Date();
  const todayLabel = `${DAYS_FR_LONG[today.getDay()]} ${today.getDate()} ${MONTHS_FR_SHORT[today.getMonth()]}`;
  const weekLabel = `Semaine ${isoWeekNo(today)}`;

  return (
    <header className="topbar">
      <div className="topbar__row">
        <div className="topbar__title">
          <span className="topbar__crumb">Pourboires</span>
          <h1 className="topbar__h1">
            {tab === "today" ? "Aujourd'hui" : tab === "calendar" ? "Calendrier" : "Historique"}
          </h1>
          <p className="topbar__sub">
            {tab === "today"
              ? `${todayLabel} · ${weekLabel}`
              : tab === "calendar"
              ? "Vue mensuelle"
              : "Toutes les saisies enregistrées"}
          </p>
        </div>
        <div className="topbar__actions">
          <span className="xp-pill">
            <span className="xp-pill__dot" />
            <span className="xp-pill__value">+{fmtInt(weekNetTotal)}</span>
            <span className="xp-pill__cur">€</span>
          </span>
        </div>
      </div>

      <nav className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === "today"}
          className={`tab ${tab === "today" ? "tab--active" : ""}`}
          onClick={() => setTab("today")}
        >
          <span className="tab__icon">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              <circle cx="7" cy="7" r="5" />
              <path d="M7 4v3l2 1.5" />
            </svg>
          </span>
          Aujourd'hui
        </button>
        <button
          role="tab"
          aria-selected={tab === "history"}
          className={`tab ${tab === "history" ? "tab--active" : ""}`}
          onClick={() => setTab("history")}
        >
          <span className="tab__icon">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              <path d="M2 3.5h10M2 7h10M2 10.5h10" />
            </svg>
          </span>
          Historique
        </button>
        <button
          role="tab"
          aria-selected={tab === "calendar"}
          className={`tab ${tab === "calendar" ? "tab--active" : ""}`}
          onClick={() => setTab("calendar")}
        >
          <span className="tab__icon">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              <rect x="1.5" y="2.5" width="11" height="10" rx="1.5" />
              <path d="M4.5 1v3M9.5 1v3M1.5 6.5h11" />
            </svg>
          </span>
          Calendrier
        </button>
      </nav>
    </header>
  );
}

// ----------------------------------------------------------------------
// Entry form
// ----------------------------------------------------------------------
function EntryForm({ onAdd }) {
  const [date, setDate] = useState(todayISO());
  const [preTax, setPreTax] = useState("");
  const [tipsCC, setTipsCC] = useState("");
  const [tipsCash, setTipsCash] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);

  const preview = useMemo(() => {
    if (!preTax && !tipsCC && !tipsCash) return null;
    return deriveService({ preTax, tipsCC, tipsCash });
  }, [preTax, tipsCC, tipsCash]);

  const valid = +preTax > 0;

  const submit = (e) => {
    e.preventDefault();
    if (!valid) {
      setError(true);
      return;
    }
    setError(false);
    onAdd({
      date,
      preTax: +preTax,
      tipsCC: +tipsCC || 0,
      tipsCash: +tipsCash || 0,
      note: note.trim(),
    });
    setDate(todayISO());
    setPreTax("");
    setTipsCC("");
    setTipsCash("");
    setNote("");
  };

  const dateDisplay = (() => {
    const d = parseDate(date);
    return `${DAYS_FR_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_FR_SHORT[d.getMonth()]}`;
  })();

  return (
    <section className="card entry">
      <header className="card__head">
        <span className="card__kicker">Nouvelle saisie</span>
        <h2 className="card__title">Service du jour</h2>
      </header>

      <form className="entry__form" onSubmit={submit}>
        <div className="form-row form-row--date">
          <span className="form-row__label">Date</span>
          <div className="form-row__field">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-date"
            />
            <span className="form-row__display">
              {dateDisplay}
              <span className="form-row__chev">›</span>
            </span>
          </div>
        </div>

        <div className="form-row">
          <span className="form-row__label">CA hors taxes</span>
          <span className="form-row__field">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              placeholder="0"
              value={preTax}
              onChange={(e) => { setPreTax(e.target.value); setError(false); }}
              className="input-num"
            />
            <span className="form-row__unit">€</span>
          </span>
        </div>

        {error && (
          <div style={{ padding: "6px 18px 8px", borderBottom: "1px solid var(--line)" }}>
            <span style={{ fontSize: "12px", color: "#C0392B", fontWeight: 500 }}>
              Le CA hors taxes est requis.
            </span>
          </div>
        )}

        <div className="form-row">
          <span className="form-row__label">Pourboires CB</span>
          <span className="form-row__field">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              placeholder="0"
              value={tipsCC}
              onChange={(e) => setTipsCC(e.target.value)}
              className="input-num"
            />
            <span className="form-row__unit">€</span>
          </span>
        </div>

        <div className="form-row">
          <span className="form-row__label">Pourboires espèces</span>
          <span className="form-row__field">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              placeholder="0"
              value={tipsCash}
              onChange={(e) => setTipsCash(e.target.value)}
              className="input-num"
            />
            <span className="form-row__unit">€</span>
          </span>
        </div>

        <div className="form-row form-row--note">
          <span className="form-row__label">Note</span>
          <span className="form-row__field">
            <input
              type="text"
              placeholder="Facultatif"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={40}
              className="input-text"
            />
          </span>
        </div>

        {preview && (
          <div className="entry__calc">
            <div className="entry__calc-row">
              <span>Reversement commis · 3%</span>
              <span>−{fmt(preview.outCommis)} €</span>
            </div>
            <div className="entry__calc-row">
              <span>Reversement bar · 1%</span>
              <span>−{fmt(preview.outBar)} €</span>
            </div>
            <div className="entry__calc-row entry__calc-row--total">
              <span>Net estimé</span>
              <span>{fmt(preview.net)} €</span>
            </div>
          </div>
        )}

        <button type="submit" className="btn-validate">
          <span className="btn-validate__icon">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 10.5L8.5 14.5L15.5 6.5" />
            </svg>
          </span>
          <span>Valider</span>
        </button>
      </form>
    </section>
  );
}

// ----------------------------------------------------------------------
// Service block (the pastel-tinted card)
// ----------------------------------------------------------------------
function ServiceBlock({ s, onDelete, isNew, showRelative }) {
  const [hover, setHover] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const d = parseDate(s.date);
  const tint = serviceTint(s);
  const bucket = transferBucket(s.date);

  const title = `${DAYS_FR_LONG[d.getDay()]}`;
  const dateLabel = `${d.getDate()} ${MONTHS_FR_SHORT[d.getMonth()]}`;
  const metaParts = [
    `CA ${fmtInt(s.preTax)} €`,
    `CB ${fmtInt(s.tipsCC)} + esp. ${fmtInt(s.tipsCash)}`,
  ];
  if (s.note) metaParts.push(`"${s.note}"`);

  const handleMouseLeave = () => {
    setHover(false);
    setPendingDelete(false);
  };

  const handleDeleteClick = () => {
    if (!pendingDelete) {
      setPendingDelete(true);
    } else {
      onDelete();
    }
  };

  return (
    <article
      className={`block block--${tint} ${isNew ? "block--new" : ""}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={handleMouseLeave}
    >
      <span className="block__drag" aria-hidden="true">
        <span /><span /><span /><span /><span /><span />
      </span>
      <span className={`block__icon block__icon--${tint}`} aria-hidden="true">
        <span className="block__icon-glyph" />
      </span>
      <div className="block__body">
        <div className="block__heading">
          <span className="block__title">{title}</span>
          <span className="block__date">{dateLabel}</span>
        </div>
        <div className="block__meta">
          {metaParts.join(" · ")}
        </div>
      </div>
      <div className="block__right">
        <span className={`bucket-pill bucket-pill--${bucket}`}>
          {bucket === "mar" ? "Mar" : "Ven"}
        </span>
        <span className="block__value">
          +{fmtInt(s.net)}<span className="block__value-cur"> €</span>
        </span>
      </div>
      {(hover || pendingDelete) && onDelete && (
        <button
          className="block__delete"
          style={pendingDelete ? { background: "#C0392B" } : {}}
          onClick={handleDeleteClick}
          aria-label={pendingDelete ? "Confirmer la suppression" : "Supprimer"}
        >
          {pendingDelete ? (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 7.5l3 3L11.5 3" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M3 3l8 8M11 3l-8 8" />
            </svg>
          )}
        </button>
      )}
    </article>
  );
}

// ----------------------------------------------------------------------
// Today view
// ----------------------------------------------------------------------
function TodayView({ services, addService, deleteService, newIds, loading }) {
  const today = new Date();
  const thisWeekKey = weekKey(today);
  const thisWeek = useMemo(
    () => services
      .filter((s) => weekKey(parseDate(s.date)) === thisWeekKey)
      .map(deriveService)
      .sort((a, b) => b.date.localeCompare(a.date)),
    [services, thisWeekKey]
  );

  return (
    <>
      <EntryForm onAdd={addService} />

      <section className="section">
        <header className="section__head">
          <span className="section__kicker">Cette semaine</span>
          <h2 className="section__title">Services enregistrés</h2>
          <span className="section__count">{thisWeek.length}</span>
        </header>

        {loading ? (
          <div className="empty-block">
            <span className="empty-block__text">Chargement…</span>
          </div>
        ) : thisWeek.length === 0 ? (
          <div className="empty-block">
            <span className="empty-block__icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                <rect x="4" y="6" width="16" height="14" rx="2" />
                <path d="M8 4v4M16 4v4M4 11h16" />
              </svg>
            </span>
            <span className="empty-block__text">Aucun service cette semaine</span>
          </div>
        ) : (
          <div className="block-list">
            {thisWeek.map((s) => (
              <ServiceBlock
                key={s.id}
                s={s}
                onDelete={() => deleteService(s.id)}
                isNew={newIds.includes(s.id)}
              />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

// ----------------------------------------------------------------------
// History view — grouped by week, scrollable timeline
// ----------------------------------------------------------------------
function HistoryView({ services, deleteService }) {
  const [filter, setFilter] = useState("all"); // all | mar | ven

  const grouped = useMemo(() => {
    const filtered = filter === "all"
      ? services
      : services.filter((s) => transferBucket(s.date) === filter);
    const der = filtered.map(deriveService);
    const byWeek = new Map();
    for (const s of der) {
      const k = weekKey(parseDate(s.date));
      if (!byWeek.has(k)) byWeek.set(k, []);
      byWeek.get(k).push(s);
    }
    const groups = Array.from(byWeek.entries())
      .map(([k, items]) => ({
        weekKey: k,
        weekNo: isoWeekNo(parseDate(k)),
        range: weekRange(k),
        items: items.sort((a, b) => b.date.localeCompare(a.date)),
        net: items.reduce((a, s) => a + s.net, 0),
        services: items.length,
      }))
      .sort((a, b) => b.weekKey.localeCompare(a.weekKey));
    return groups;
  }, [services, filter]);

  const totalAll = useMemo(
    () => services.map(deriveService).reduce((a, s) => a + s.net, 0),
    [services]
  );
  const totalServices = services.length;

  const todayWeek = weekKey(new Date());

  return (
    <>
      <section className="card stat-summary">
        <div className="stat-summary__row">
          <div className="stat-summary__cell">
            <span className="stat-summary__label">Net cumulé</span>
            <span className="stat-summary__value">+{fmtInt(totalAll)} €</span>
          </div>
          <div className="stat-summary__cell">
            <span className="stat-summary__label">Services</span>
            <span className="stat-summary__value">{totalServices}</span>
          </div>
          <div className="stat-summary__cell">
            <span className="stat-summary__label">Semaines</span>
            <span className="stat-summary__value">{grouped.length}</span>
          </div>
        </div>
      </section>

      <div className="filter-row">
        <button
          className={`filter-chip ${filter === "all" ? "filter-chip--active" : ""}`}
          onClick={() => setFilter("all")}
        >
          Tout
        </button>
        <button
          className={`filter-chip ${filter === "mar" ? "filter-chip--active" : ""}`}
          onClick={() => setFilter("mar")}
        >
          <span className="filter-chip__dot filter-chip__dot--mar" />
          Virement mardi
        </button>
        <button
          className={`filter-chip ${filter === "ven" ? "filter-chip--active" : ""}`}
          onClick={() => setFilter("ven")}
        >
          <span className="filter-chip__dot filter-chip__dot--ven" />
          Virement vendredi
        </button>
      </div>

      <div className="history">
        {grouped.length === 0 ? (
          <div className="empty-block">
            <span className="empty-block__text">Aucune saisie pour ce filtre.</span>
          </div>
        ) : (
          grouped.map((g) => (
            <WeekGroup
              key={g.weekKey}
              group={g}
              isCurrent={g.weekKey === todayWeek}
              onDelete={deleteService}
            />
          ))
        )}
      </div>
    </>
  );
}

function WeekGroup({ group, isCurrent, onDelete }) {
  const [expanded, setExpanded] = useState(isCurrent);

  return (
    <section className={`week-group ${expanded ? "week-group--open" : ""}`}>
      <button
        className="week-group__head"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <div className="week-group__left">
          <span className="week-group__week">
            <span className="week-group__week-num">S{group.weekNo}</span>
            {isCurrent && <span className="week-group__badge">en cours</span>}
          </span>
          <span className="week-group__range">{group.range}</span>
        </div>
        <div className="week-group__right">
          <span className="week-group__net">+{fmtInt(group.net)} €</span>
          <span className="week-group__count">{group.services} svc</span>
          <span className={`week-group__chev ${expanded ? "week-group__chev--open" : ""}`}>›</span>
        </div>
      </button>

      {expanded && (
        <div className="week-group__body">
          <div className="block-list">
            {group.items.map((s) => (
              <ServiceBlock
                key={s.id}
                s={s}
                onDelete={() => onDelete(s.id)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ----------------------------------------------------------------------
// Sticky summary (today view only)
// ----------------------------------------------------------------------
function SummaryBar({ services }) {
  const today = new Date();
  const thisWeekKey = weekKey(today);

  const t = useMemo(() => {
    const der = services
      .filter((s) => weekKey(parseDate(s.date)) === thisWeekKey)
      .map(deriveService);
    const mar = der.filter((s) => transferBucket(s.date) === "mar");
    const ven = der.filter((s) => transferBucket(s.date) === "ven");
    return {
      net: der.reduce((a, s) => a + s.net, 0),
      mar: mar.reduce((a, s) => a + s.net, 0),
      ven: ven.reduce((a, s) => a + s.net, 0),
      marCount: mar.length,
      venCount: ven.length,
    };
  }, [services, thisWeekKey]);

  return (
    <footer className="summary">
      <div className="stat-card stat-card--em">
        <span className="stat-card__label">Net semaine</span>
        <span className="stat-card__value">+{fmtInt(t.net)}<span className="stat-card__cur"> €</span></span>
      </div>
      <div className="stat-card">
        <span className="stat-card__label">
          <span className="stat-card__dot stat-card__dot--mar" />
          Mardi
        </span>
        <span className="stat-card__value">+{fmtInt(t.mar)}<span className="stat-card__cur"> €</span></span>
        <span className="stat-card__sub">{t.marCount} svc</span>
      </div>
      <div className="stat-card">
        <span className="stat-card__label">
          <span className="stat-card__dot stat-card__dot--ven" />
          Vendredi
        </span>
        <span className="stat-card__value">+{fmtInt(t.ven)}<span className="stat-card__cur"> €</span></span>
        <span className="stat-card__sub">{t.venCount} svc</span>
      </div>
    </footer>
  );
}

// ----------------------------------------------------------------------
// Calendar view
// ----------------------------------------------------------------------
function CalendarView({ services }) {
  const [viewDate, setViewDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const dayMap = useMemo(() => {
    const map = new Map();
    for (const s of services) {
      const derived = deriveService(s);
      if (!map.has(s.date)) map.set(s.date, []);
      map.get(s.date).push(derived);
    }
    return map;
  }, [services]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const cells = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDow = (firstDay.getDay() + 6) % 7; // 0=Mon … 6=Sun
    const arr = Array(startDow).fill(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [year, month]);

  const today = todayISO();

  // Monthly stats
  const monthStats = useMemo(() => {
    let net = 0, count = 0;
    for (const [iso, dayServices] of dayMap) {
      const d = parseDate(iso);
      if (d.getFullYear() === year && d.getMonth() === month) {
        net += dayServices.reduce((a, s) => a + s.net, 0);
        count += dayServices.length;
      }
    }
    return { net, count };
  }, [dayMap, year, month]);

  return (
    <section className="calendar-section">
      <div className="cal-nav">
        <button
          className="cal-nav__btn"
          onClick={() => setViewDate(new Date(year, month - 1, 1))}
          aria-label="Mois précédent"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 12L6 8l4-4" />
          </svg>
        </button>
        <div className="cal-nav__center">
          <span className="cal-nav__label">{MONTHS_FR_LONG[month]} {year}</span>
          {monthStats.count > 0 && (
            <span className="cal-nav__summary">
              {monthStats.count} svc · +{fmtInt(monthStats.net)} €
            </span>
          )}
        </div>
        <button
          className="cal-nav__btn"
          onClick={() => setViewDate(new Date(year, month + 1, 1))}
          aria-label="Mois suivant"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 4l4 4-4 4" />
          </svg>
        </button>
      </div>

      <div className="cal-grid">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
          <div key={d} className="cal-dow">{d}</div>
        ))}

        {cells.map((date, i) => {
          if (!date) return <div key={`e-${i}`} className="cal-cell cal-cell--empty" />;
          const iso = isoFromDate(date);
          const dayServices = dayMap.get(iso) || [];
          const isToday = iso === today;
          const hasService = dayServices.length > 0;
          const tint = hasService ? serviceTint(dayServices[0]) : null;
          const net = dayServices.reduce((a, s) => a + s.net, 0);

          return (
            <div
              key={iso}
              className={[
                "cal-cell",
                hasService ? `cal-cell--${tint}` : "",
                isToday ? "cal-cell--today" : "",
              ].filter(Boolean).join(" ")}
            >
              <span className="cal-cell__day">{date.getDate()}</span>
              {hasService && (
                <span className="cal-cell__net">+{fmtInt(net)}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------------
// App
// ----------------------------------------------------------------------
function App() {
  const [tab, setTab] = useState("today");
  const [services, setServices] = useState([]);
  const [newIds, setNewIds] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    db.from("services")
      .select("*")
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (data) setServices(data.map(rowToService));
        setLoading(false);
      });
  }, []);

  const addService = async (s) => {
    const id = Date.now();
    const { error } = await db.from("services").insert(serviceToRow({ ...s, id }));
    if (!error) {
      setServices((prev) => [...prev, { ...s, id }]);
      setNewIds((prev) => [...prev, id]);
      setTimeout(() => setNewIds((prev) => prev.filter((x) => x !== id)), 1500);
    }
  };

  const deleteService = async (id) => {
    const { error } = await db.from("services").delete().eq("id", id);
    if (!error) {
      setServices((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const weekNetTotal = useMemo(() => {
    const thisWeekKey = weekKey(new Date());
    return services
      .filter((s) => weekKey(parseDate(s.date)) === thisWeekKey)
      .map(deriveService)
      .reduce((a, s) => a + s.net, 0);
  }, [services]);

  return (
    <div className={`app app--${tab}`}>
      <TopBar tab={tab} setTab={setTab} weekNetTotal={weekNetTotal} />

      <main className="main">
        {tab === "today" ? (
          <TodayView
            services={services}
            addService={addService}
            deleteService={deleteService}
            newIds={newIds}
            loading={loading}
          />
        ) : tab === "calendar" ? (
          <CalendarView services={services} />
        ) : (
          <HistoryView
            services={services}
            deleteService={deleteService}
          />
        )}
      </main>

      {tab === "today" && <SummaryBar services={services} />}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
