import type { Metadata } from "next";
import Link from "next/link";
import { guidesByCategory, type Category } from "@/lib/categories";
import standalonePosts from "@/data/instagram-standalone.json";
import { adminSecret, igLib, isAdmin, type IgDraft, type IgGuide } from "@/lib/instagram-admin";
import {
  formatPublishedAt,
  formatPublishWhen,
  instagramReelSeed,
  instagramSchedule,
  romeToday,
} from "@/lib/instagram-schedule";
import { LoginForm, LogoutButton } from "./forms";
import { ReelBadge } from "./reel-form";
import { ScheduleDateForm } from "./schedule-date-form";

export const metadata: Metadata = {
  title: "Post Instagram",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const LABELS: Record<string, string> = {
  isole: "Isole",
  attivita: "Attività",
  guida: "Guida",
  utilities: "Utilità",
  consapevolezza: "Consapevolezza",
};

const SITE_GROUPS = ["isole", "attivita", "guida", "utilities", "consapevolezza"] as const;

function articleSlugOf(guide: IgGuide) {
  if (guide.articleSlug) return guide.articleSlug;
  const idx = guide.slug.indexOf("--");
  if (idx > 0) return guide.slug.slice(0, idx);
  return guide.slug;
}

function articleTitle(category: string, articleSlug: string) {
  if (category === "consapevolezza") {
    const hit = standalonePosts.find((item) => item.articleSlug === articleSlug);
    if (hit) {
      const titles: Record<string, string> = {
        "rispetto-ambiente": "Rispetto ambiente",
        "tramonto-responsabile": "Tramonto responsabile",
        "bandiere-blu-2026-sardegna": "Bandiere Blu 2026",
      };
      return titles[articleSlug] || hit.title;
    }
  }
  const cat = category as Category;
  const entry = guidesByCategory[cat]?.find((guide) => guide.slug === articleSlug);
  return entry?.title.it || articleSlug;
}

function statusKind(item: IgDraft | undefined, today: string) {
  if (!item) return "none" as const;
  if (item.status === "published") return "published" as const;
  if (!item.scheduledFor) return "none" as const;
  if (item.scheduledFor < today) return "late" as const;
  if (item.scheduledFor === today) return "today" as const;
  return "planned" as const;
}

function StatusPill({
  item,
  today,
}: {
  item: IgDraft | undefined;
  today: string;
}) {
  const kind = statusKind(item, today);
  if (kind === "published") {
    return (
      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
        {item?.publishedAt ? formatPublishedAt(item.publishedAt) : "pubblicato"}
      </span>
    );
  }
  if (kind === "late") {
    return (
      <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-800">
        in ritardo · {formatPublishWhen(item!.scheduledFor!)}
      </span>
    );
  }
  if (kind === "today") {
    return (
      <span className="inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-900">
        oggi · {formatPublishWhen(item!.scheduledFor!)}
      </span>
    );
  }
  if (kind === "planned") {
    return (
      <span className="inline-flex rounded-full bg-mare/5 px-2 py-0.5 text-[11px] font-medium text-mare/80">
        {formatPublishWhen(item!.scheduledFor!)}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-slate/5 px-2 py-0.5 text-[11px] text-slate/50">
      senza data
    </span>
  );
}

function PostRow({
  guide,
  row,
  today,
  label,
}: {
  guide: IgGuide;
  row: IgDraft | undefined;
  today: string;
  label: string;
}) {
  const id = `${guide.category}/${guide.slug}`;
  const kind = statusKind(row, today);
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-3 px-3 py-3 transition ${
        kind === "published"
          ? "bg-emerald-50/40"
          : kind === "late"
            ? "bg-rose-50/50"
            : kind === "today"
              ? "bg-sky-50/50"
              : "bg-white/70 hover:bg-white"
      }`}
    >
      <div className="min-w-0 flex-1">
        <Link
          href={`/admin/instagram/${id}`}
          className="font-medium text-slate hover:text-mare hover:underline"
        >
          {label}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <StatusPill item={row} today={today} />
          <ReelBadge status={row?.reelStatus} />
        </div>
      </div>
      <ScheduleDateForm id={id} date={row?.scheduledFor ?? ""} />
    </li>
  );
}

export default async function InstagramAdminPage() {
  if (!adminSecret()) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <h1 className="font-serif text-3xl text-mare">Post Instagram</h1>
        <p className="mt-4 text-sm">
          Aggiungi <code>INSTAGRAM_ADMIN_SECRET</code> in <code>.env</code> e riavvia il sito.
        </p>
      </main>
    );
  }
  if (!(await isAdmin())) {
    return (
      <main className="px-6">
        <LoginForm />
      </main>
    );
  }

  const lib = await igLib();
  await lib.ensureScheduleSeeded(instagramSchedule);
  await lib.ensureReelSeeded(instagramReelSeed);
  await lib.ensureSectionPostsSeeded("2027-01-17");
  const guides = lib.loadGuides();
  const queue = await lib.readQueue();
  const byId = new Map(queue.items.map((item: IgDraft) => [item.id, item]));
  const today = romeToday();

  const titleById = new Map<string, string>(
    guides.map((guide) => {
      const article = articleSlugOf(guide);
      const parent = articleTitle(guide.category, article);
      const label =
        article !== guide.slug || guide.sectionBasename || guide.slug.includes("--")
          ? `${parent} · ${guide.title}`
          : guide.title;
      return [`${guide.category}/${guide.slug}`, label];
    })
  );

  const calendar = queue.items
    .filter((item: IgDraft) => item.scheduledFor)
    .sort((a: IgDraft, b: IgDraft) =>
      (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? "")
    );

  const publishedCount = queue.items.filter((item) => item.status === "published").length;
  const lateCount = queue.items.filter(
    (item) =>
      item.status !== "published" && item.scheduledFor && item.scheduledFor < today
  ).length;

  return (
    <main className="relative min-h-screen">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-mare/10 via-sabbia to-transparent"
      />

      <div className="relative mx-auto max-w-3xl px-6 py-12">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-mare/10 pb-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-mare/60">
              Admin editoriale
            </p>
            <h1 className="mt-2 font-serif text-4xl text-mare md:text-5xl">Post Instagram</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate/70">
              Stessa mappa del sito: categoria → articolo → sezione. Orario di riferimento 19:00.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-full bg-white/80 px-2.5 py-1 text-slate/70 ring-1 ring-mare/10">
                {guides.length} post
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-100">
                {publishedCount} pubblicati
              </span>
              {lateCount > 0 ? (
                <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-800 ring-1 ring-rose-100">
                  {lateCount} in ritardo
                </span>
              ) : null}
            </div>
          </div>
          <LogoutButton />
        </header>

        <nav className="mt-6 flex flex-wrap gap-2">
          {SITE_GROUPS.map((category) => (
            <a
              key={category}
              href={`#cat-${category}`}
              className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-mare shadow-sm ring-1 ring-mare/10 transition hover:bg-mare hover:text-white"
            >
              {LABELS[category]}
            </a>
          ))}
          <a
            href="#calendario"
            className="rounded-full bg-mare/5 px-3 py-1.5 text-xs font-medium text-mare/80 ring-1 ring-mare/10 transition hover:bg-mare/10"
          >
            Calendario
          </a>
        </nav>

        <div className="mt-10 space-y-10">
          {SITE_GROUPS.map((category) => {
            const inCategory = guides.filter((guide) => guide.category === category);
            const articleOrder =
              category === "consapevolezza"
                ? [...new Set(standalonePosts.map((item) => item.articleSlug))]
                : (guidesByCategory[category as Category] || []).map((guide) => guide.slug);

            const present = new Set(inCategory.map((guide) => articleSlugOf(guide)));
            const articles = articleOrder.filter((slug) => present.has(slug));
            for (const slug of present) {
              if (!articles.includes(slug)) articles.push(slug);
            }

            return (
              <section key={category} id={`cat-${category}`} className="scroll-mt-8">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <h2 className="font-serif text-3xl text-mare">{LABELS[category]}</h2>
                  <span className="text-xs text-slate/50">{inCategory.length} sezioni</span>
                </div>

                <div className="space-y-4">
                  {articles.map((articleSlug) => {
                    const sections = inCategory.filter(
                      (guide) => articleSlugOf(guide) === articleSlug
                    );
                    return (
                      <article
                        key={`${category}/${articleSlug}`}
                        className="overflow-hidden rounded-2xl bg-white/60 shadow-sm ring-1 ring-mare/10 backdrop-blur-sm"
                      >
                        <div className="border-b border-mare/10 bg-gradient-to-r from-mare/8 to-transparent px-4 py-3">
                          <h3 className="font-serif text-lg text-mare">
                            {articleTitle(category, articleSlug)}
                          </h3>
                          <p className="mt-0.5 text-[11px] text-slate/50">
                            {sections.length} post · /it/
                            {category === "consapevolezza"
                              ? articleSlug
                              : `${category}/${articleSlug}`}
                          </p>
                        </div>
                        <ul className="divide-y divide-mare/5">
                          {sections.map((guide) => {
                            const id = `${guide.category}/${guide.slug}`;
                            return (
                              <PostRow
                                key={id}
                                guide={guide}
                                row={byId.get(id)}
                                today={today}
                                label={guide.title}
                              />
                            );
                          })}
                        </ul>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <section id="calendario" className="mt-14 scroll-mt-8 border-t border-mare/10 pt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="font-serif text-3xl text-mare">Calendario</h2>
            <span className="text-xs text-slate/50">ordine per data</span>
          </div>
          <ul className="overflow-hidden rounded-2xl bg-white/60 shadow-sm ring-1 ring-mare/10">
            {calendar.map((item: IgDraft, index) => {
              const title = titleById.get(item.id) ?? item.slug;
              const date = item.scheduledFor ?? "";
              const kind = statusKind(item, today);
              return (
                <li
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                    index > 0 ? "border-t border-mare/5" : ""
                  } ${
                    kind === "published"
                      ? "bg-emerald-50/40"
                      : kind === "late"
                        ? "bg-rose-50/40"
                        : kind === "today"
                          ? "bg-sky-50/40"
                          : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/instagram/${item.id}`}
                      className="font-medium text-slate hover:text-mare hover:underline"
                    >
                      {title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <StatusPill item={item} today={today} />
                      <ReelBadge status={item.reelStatus} />
                    </div>
                  </div>
                  <ScheduleDateForm id={item.id} date={date} />
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </main>
  );
}
