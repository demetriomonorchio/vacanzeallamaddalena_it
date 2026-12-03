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

function StatusLabel({
  item,
  today,
}: {
  item: IgDraft | undefined;
  today: string;
}) {
  if (!item) return <span className="text-xs text-slate/60">senza data</span>;
  if (item.status === "published" && item.publishedAt) {
    return (
      <span className="text-xs text-slate/60">
        {formatPublishedAt(item.publishedAt)} · pubblicato
      </span>
    );
  }
  if (item.status === "published") {
    return <span className="text-xs text-slate/60">pubblicato</span>;
  }
  if (!item.scheduledFor) {
    return <span className="text-xs text-slate/60">senza data</span>;
  }
  const when =
    item.scheduledFor < today
      ? "in ritardo"
      : item.scheduledFor === today
        ? "oggi"
        : "";
  return (
    <span className="text-xs text-slate/60">
      {formatPublishWhen(item.scheduledFor)}
      {when ? ` · ${when}` : ""}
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
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5 pl-3">
      <div className="min-w-0">
        <Link href={`/admin/instagram/${id}`} className="hover:underline">
          {label}
        </Link>
        <div className="mt-0.5">
          <ReelBadge status={row?.reelStatus} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ScheduleDateForm id={id} date={row?.scheduledFor ?? ""} />
        <StatusLabel item={row} today={today} />
      </div>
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

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-serif text-4xl text-mare">Post Instagram</h1>
        <LogoutButton />
      </div>
      <p className="mt-2 text-sm text-slate/70">
        Post organizzati come sul sito: categoria → articolo → sezione. Orario di riferimento
        19:00.
      </p>

      <section className="mt-8">
        <h2 className="font-serif text-2xl text-mare">Calendario</h2>
        <ul className="mt-3 divide-y divide-slate/10 border-y border-slate/10">
          {calendar.map((item: IgDraft) => {
            const title = titleById.get(item.id) ?? item.slug;
            const date = item.scheduledFor ?? "";
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <Link href={`/admin/instagram/${item.id}`} className="hover:underline">
                    {title}
                  </Link>
                  <div className="mt-0.5">
                    <ReelBadge status={item.reelStatus} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ScheduleDateForm id={item.id} date={date} />
                  <StatusLabel item={item} today={today} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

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
            <section key={category}>
              <h2 className="font-serif text-2xl text-mare">{LABELS[category]}</h2>
              <div className="mt-4 space-y-6">
                {articles.map((articleSlug) => {
                  const sections = inCategory.filter(
                    (guide) => articleSlugOf(guide) === articleSlug
                  );
                  return (
                    <div key={`${category}/${articleSlug}`}>
                      <h3 className="font-serif text-lg text-mare/90">
                        {articleTitle(category, articleSlug)}
                      </h3>
                      <ul className="mt-2 divide-y divide-slate/10 border-y border-slate/10">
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
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
