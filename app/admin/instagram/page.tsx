import type { Metadata } from "next";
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
import { LoginForm } from "./forms";
import { AdminBoard, type BoardPost } from "./admin-board";

export const metadata: Metadata = {
  title: "Post Instagram",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function articleSlugOf(guide: IgGuide) {
  if (guide.articleSlug) return guide.articleSlug;
  const idx = guide.slug.indexOf("--");
  if (idx > 0) return guide.slug.slice(0, idx);
  return guide.slug;
}

function articleTitle(category: string, articleSlug: string) {
  if (category === "consapevolezza") {
    const titles: Record<string, string> = {
      "rispetto-ambiente": "Rispetto ambiente",
      "tramonto-responsabile": "Tramonto responsabile",
      "bandiere-blu-2026-sardegna": "Bandiere Blu 2026",
    };
    return titles[articleSlug] || articleSlug;
  }
  const entry = guidesByCategory[category as Category]?.find((guide) => guide.slug === articleSlug);
  return entry?.title.it || articleSlug;
}

function articleHref(category: string, articleSlug: string) {
  if (category === "consapevolezza") return `/it/${articleSlug}`;
  return `/it/${category}/${articleSlug}`;
}

function statusKind(item: IgDraft | undefined, today: string): BoardPost["kind"] {
  if (!item) return "none";
  if (item.status === "published") return "published";
  if (!item.scheduledFor) return "none";
  if (item.scheduledFor < today) return "late";
  if (item.scheduledFor === today) return "today";
  return "planned";
}

function statusLabel(item: IgDraft | undefined, kind: BoardPost["kind"]) {
  if (kind === "published") {
    return item?.publishedAt
      ? `${formatPublishedAt(item.publishedAt)} · pubblicato`
      : "pubblicato";
  }
  if (kind === "late") return `in ritardo · ${formatPublishWhen(item!.scheduledFor!)}`;
  if (kind === "today") return `oggi · ${formatPublishWhen(item!.scheduledFor!)}`;
  if (kind === "planned") return formatPublishWhen(item!.scheduledFor!);
  return "senza data";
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

  const postsFromGuides: BoardPost[] = guides.map((guide) => {
    const id = `${guide.category}/${guide.slug}`;
    const row = byId.get(id);
    const articleSlug = articleSlugOf(guide);
    const parent = articleTitle(guide.category, articleSlug);
    const kind = statusKind(row, today);
    const calendarTitle =
      articleSlug !== guide.slug || guide.sectionBasename || guide.slug.includes("--")
        ? `${parent} · ${guide.title}`
        : guide.title;
    return {
      id,
      category: guide.category,
      title: guide.title,
      calendarTitle,
      articleSlug,
      articleTitle: parent,
      articleHref: articleHref(guide.category, articleSlug),
      scheduledFor: row?.scheduledFor,
      publishedAt: row?.publishedAt,
      status: row?.status || "draft",
      reelStatus: row?.reelStatus,
      kind,
      statusLabel: statusLabel(row, kind),
    };
  });

  // Articoli interi già pubblicati (prima dello split sezioni) restano in coda DB
  // ma non sono più nelle guide: li rimettiamo in board/calendario/conteggi.
  const guideIds = new Set(postsFromGuides.map((post) => post.id));
  const legacyPublished: BoardPost[] = queue.items
    .filter((item) => !guideIds.has(item.id) && item.status === "published")
    .map((item) => {
      const articleSlug = item.slug.includes("--")
        ? item.slug.slice(0, item.slug.indexOf("--"))
        : item.slug;
      const parent = articleTitle(item.category, articleSlug);
      const kind = statusKind(item, today);
      return {
        id: item.id,
        category: item.category,
        title: `${parent} (completo)`,
        calendarTitle: `${parent} (completo)`,
        articleSlug,
        articleTitle: parent,
        articleHref: articleHref(item.category, articleSlug),
        scheduledFor: item.scheduledFor || item.publishedAt?.slice(0, 10),
        publishedAt: item.publishedAt,
        status: item.status,
        reelStatus: item.reelStatus,
        kind,
        statusLabel: statusLabel(item, kind),
      };
    });

  const posts = [...postsFromGuides, ...legacyPublished];

  const articleOrderByCategory: Record<string, string[]> = {
    isole: guidesByCategory.isole.map((guide) => guide.slug),
    attivita: guidesByCategory.attivita.map((guide) => guide.slug),
    guida: guidesByCategory.guida.map((guide) => guide.slug),
    utilities: guidesByCategory.utilities.map((guide) => guide.slug),
    consapevolezza: [...new Set(standalonePosts.map((item) => item.articleSlug))],
  };

  return <AdminBoard posts={posts} articleOrderByCategory={articleOrderByCategory} />;
}
