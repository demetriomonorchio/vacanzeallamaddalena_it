import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { guidesByCategory, type Category } from "@/lib/categories";
import standalonePosts from "@/data/instagram-standalone.json";
import { adminSecret, igLib, isAdmin, type IgGuide } from "@/lib/instagram-admin";
import {
  formatPublishedAt,
  formatPublishLong,
  instagramReelSeed,
  instagramSchedule,
} from "@/lib/instagram-schedule";
import { LoginForm, LogoutButton, PublishForm } from "../../forms";
import { PublishStatusForm } from "../../publish-status-form";
import { ReelForm } from "../../reel-form";
import { ScheduleDateForm } from "../../schedule-date-form";

export const metadata: Metadata = {
  title: "Anteprima post",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CATEGORIES = new Set(["isole", "attivita", "guida", "utilities", "consapevolezza"]);

/** Articolo intero legacy (pubblicato prima dello split sezioni). */
function resolveLegacyGuide(category: string, slug: string): IgGuide | null {
  if (slug.includes("--")) return null;

  if (category === "consapevolezza") {
    const hit = standalonePosts.find(
      (item) => item.articleSlug === slug || item.slug === slug
    );
    if (!hit) return null;
    return {
      category,
      slug,
      title: hit.title,
      excerpt: hit.excerpt,
      articleSlug: hit.articleSlug || slug,
    };
  }

  if (!(category in guidesByCategory)) return null;
  const entry = guidesByCategory[category as Category].find((guide) => guide.slug === slug);
  if (!entry) return null;
  return {
    category,
    slug,
    title: entry.title.it,
    excerpt: entry.excerpt.it,
  };
}

function publicArticleHref(category: string, slug: string, guide: IgGuide) {
  if (category === "consapevolezza") {
    return `/it/${guide.articleSlug || slug.split("--")[0] || slug}`;
  }
  const articleSlug = guide.articleSlug || (slug.includes("--") ? slug.split("--")[0] : slug);
  return `/it/${category}/${articleSlug}`;
}

export default async function InstagramPreviewPage({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}) {
  if (!adminSecret()) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16 text-sm">
        Aggiungi <code>INSTAGRAM_ADMIN_SECRET</code> in <code>.env</code> e riavvia il sito.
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

  const { category, slug } = await params;
  if (!CATEGORIES.has(category)) notFound();

  const lib = await igLib();
  await lib.ensureScheduleSeeded(instagramSchedule);
  await lib.ensureReelSeeded(instagramReelSeed);
  await lib.ensureSectionPostsSeeded("2027-01-17");

  const guide =
    lib.loadGuides().find((item) => item.category === category && item.slug === slug) ||
    resolveLegacyGuide(category, slug);
  if (!guide) notFound();

  const isLegacyWhole = !guide.articleSlug && !guide.sectionBasename && !slug.includes("--");
  const queue = await lib.readQueue();
  const saved = queue.items.find((item) => item.id === `${category}/${slug}`);
  let draftError = "";
  let draft: ReturnType<typeof lib.buildDraft> | null = null;
  try {
    draft = lib.buildDraft(guide);
  } catch (error) {
    draftError = error instanceof Error ? error.message : "Anteprima non disponibile";
  }

  const imageSrc = draft?.imageUrl.replace("https://vacanzeallamaddalena.it", "") ?? "";
  const scheduledFor = saved?.scheduledFor;
  const siteHref = publicArticleHref(category, slug, guide);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex items-baseline justify-between gap-4">
        <Link href="/admin/instagram" className="text-sm text-slate/70 underline">
          Tutte le guide
        </Link>
        <LogoutButton />
      </div>
      <h1 className="mt-6 font-serif text-4xl text-mare">{guide.title}</h1>
      {isLegacyWhole ? (
        <p className="mt-2 text-xs text-slate/55">
          Articolo completo (pubblicato prima dello split in sezioni)
        </p>
      ) : null}
      <p className="mt-2 text-sm">
        <Link
          href={siteHref}
          target="_blank"
          rel="noreferrer"
          className="text-mare underline underline-offset-2"
        >
          Apri articolo sul sito
        </Link>
      </p>
      {saved?.status === "published" && saved.publishedAt ? (
        <p className="mt-3 text-sm text-slate/70">
          Pubblicato {formatPublishedAt(saved.publishedAt)}
          {scheduledFor ? ` · in calendario era ${formatPublishLong(scheduledFor)}` : ""}
        </p>
      ) : null}
      {scheduledFor ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate/70">
          {saved?.status === "published" ? null : (
            <span>In programma {formatPublishLong(scheduledFor)}</span>
          )}
          <ScheduleDateForm id={`${category}/${slug}`} date={scheduledFor} />
        </div>
      ) : null}
      {saved?.status === "published" && saved.permalink ? (
        <p className="mt-3 text-sm">
          Già pubblicato.{" "}
          <a className="underline" href={saved.permalink} target="_blank" rel="noreferrer">
            Vedi su Instagram
          </a>
          {saved.facebookPermalink ? (
            <>
              {" "}
              ·{" "}
              <a className="underline" href={saved.facebookPermalink} target="_blank" rel="noreferrer">
                Vedi su Facebook
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      <div className="mt-4">
        <PublishStatusForm
          id={`${category}/${slug}`}
          published={saved?.status === "published"}
          returnTo="detail"
        />
      </div>
      {draftError ? <p className="mt-6 text-sm text-red-700">{draftError}</p> : null}
      {draft ? (
        <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,280px)_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageSrc} alt={guide.title} className="w-full bg-white" />
          <div className="space-y-6">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{draft.caption}</pre>
            {saved?.status === "published" && saved.facebookPermalink ? null : (
              <PublishForm id={draft.id} />
            )}
            <ReelForm
              id={`${category}/${slug}`}
              status={saved?.reelStatus || "skip"}
              notes={saved?.reelNotes || ""}
            />
          </div>
        </div>
      ) : null}
    </main>
  );
}
