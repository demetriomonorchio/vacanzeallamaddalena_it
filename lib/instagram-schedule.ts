export const PUBLISH_TIME = "19:00";

/**
 * Seed iniziale del calendario (scelta editoriale mar/sab 19:00).
 * La sorgente operativa è Neon (`scheduled_for`); queste date si applicano
 * solo se la riga non ha ancora una data.
 */
export const instagramSchedule = [
  // già pubblicati (storico)
  { date: "2026-10-31", category: "guida", slug: "quando-venire" },
  { date: "2026-11-03", category: "isole", slug: "caprera" },
  { date: "2026-11-07", category: "utilities", slug: "come-arrivare" },
  { date: "2026-11-10", category: "isole", slug: "spiagge-budelli-spargi" },
  { date: "2026-11-14", category: "guida", slug: "venti" },
  { date: "2026-11-17", category: "isole", slug: "isole-minori" },
  // da pubblicare nov–dic 2026
  { date: "2026-11-15", category: "guida", slug: "spiagge" },
  { date: "2026-11-18", category: "attivita", slug: "tour-barca" },
  { date: "2026-11-22", category: "utilities", slug: "parco-nazionale" },
  { date: "2026-11-25", category: "attivita", slug: "trekking" },
  { date: "2026-11-29", category: "guida", slug: "luce-fotografia" },
  { date: "2026-12-02", category: "utilities", slug: "vivere-il-borgo" },
  { date: "2026-12-06", category: "guida", slug: "food" },
  { date: "2026-12-09", category: "utilities", slug: "ecologia" },
  { date: "2026-12-13", category: "utilities", slug: "servizi" },
  // consapevolezza: 3 post per articolo (sezioni)
  { date: "2026-12-16", category: "consapevolezza", slug: "rispetto-ambiente-numeri" },
  { date: "2026-12-18", category: "consapevolezza", slug: "rispetto-ambiente-perche" },
  { date: "2026-12-20", category: "consapevolezza", slug: "rispetto-ambiente-decalogo" },
  { date: "2026-12-23", category: "consapevolezza", slug: "tramonto-responsabile-ebbrezza" },
  { date: "2026-12-27", category: "consapevolezza", slug: "tramonto-responsabile-vetro" },
  { date: "2026-12-30", category: "consapevolezza", slug: "tramonto-responsabile-decalogo" },
  { date: "2027-01-06", category: "consapevolezza", slug: "bandiere-blu-teulada" },
  { date: "2027-01-10", category: "consapevolezza", slug: "bandiere-blu-elenco" },
  { date: "2027-01-13", category: "consapevolezza", slug: "bandiere-blu-sostenibilita" },
  // febbraio 2027 (blocco mare / primavera)
  { date: "2027-02-10", category: "attivita", slug: "vela" },
  { date: "2027-02-14", category: "attivita", slug: "diving-snorkeling" },
  { date: "2027-02-17", category: "attivita", slug: "kayak-sport-acquatici" },
  { date: "2027-02-21", category: "attivita", slug: "puntiimmersione" },
] as const;

export type ScheduledPost = (typeof instagramSchedule)[number];

export type ReelStatus = "skip" | "todo" | "done";

/** Seed Reel: solo promemoria montaggio manuale, nessuna pubblicazione auto. */
export const instagramReelSeed = [
  {
    category: "guida",
    slug: "spiagge",
    status: "todo" as const,
    notes: "Hook: 3 spiagge in 20s. Shot: acqua, sabbia, silenzio. CTA: guida in bio.",
  },
  {
    category: "attivita",
    slug: "trekking",
    status: "todo" as const,
    notes: "Hook: sentiero + vista. Shot: roccia, macchia, panorama. CTA: guida trekking.",
  },
  {
    category: "guida",
    slug: "luce-fotografia",
    status: "todo" as const,
    notes: "Hook: golden hour. Shot: luce bassa, riflessi, dettaglio. CTA: guida luce.",
  },
  {
    category: "guida",
    slug: "food",
    status: "todo" as const,
    notes: "Opzionale: solo con video/piatti belli. Hook: tavola di porto. CTA: guida food.",
  },
  {
    category: "attivita",
    slug: "vela",
    status: "todo" as const,
    notes: "Priorità: movimento barca/vento. Shot: scotte, mare, costa. CTA: guida vela.",
  },
  {
    category: "attivita",
    slug: "diving-snorkeling",
    status: "todo" as const,
    notes: "Hook: sotto/sopra acqua. Shot: immersione, maschera, blu. CTA: guida diving.",
  },
  {
    category: "attivita",
    slug: "tour-barca",
    status: "skip" as const,
    notes: "",
  },
  {
    category: "utilities",
    slug: "parco-nazionale",
    status: "skip" as const,
    notes: "",
  },
  {
    category: "utilities",
    slug: "vivere-il-borgo",
    status: "skip" as const,
    notes: "",
  },
  {
    category: "utilities",
    slug: "ecologia",
    status: "skip" as const,
    notes: "",
  },
  {
    category: "utilities",
    slug: "servizi",
    status: "skip" as const,
    notes: "",
  },
  {
    category: "attivita",
    slug: "kayak-sport-acquatici",
    status: "skip" as const,
    notes: "Reel solo se hai clip kayak; altrimenti skip.",
  },
  {
    category: "attivita",
    slug: "puntiimmersione",
    status: "skip" as const,
    notes: "",
  },
] as const;

export function romeToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function atNoon(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function formatPublishWhen(iso: string) {
  const label = new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(atNoon(iso));
  return `${label} · ${PUBLISH_TIME}`;
}

/** Data/ora reale di pubblicazione (fuso di Roma). */
export function formatPublishedAt(iso: string) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));
}

export function formatPublishLong(iso: string) {
  const label = new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(atNoon(iso));
  return `${label} alle ${PUBLISH_TIME}`;
}

export function scheduleFor(category: string, slug: string) {
  return instagramSchedule.find((item) => item.category === category && item.slug === slug);
}
