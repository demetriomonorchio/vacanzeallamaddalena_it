import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { guidesByCategory, type Category } from "@/lib/categories";
import standalonePosts from "@/data/instagram-standalone.json";
import sectionSources from "@/data/instagram-section-sources.json";

const COOKIE = "ig_admin";

export type IgGuide = {
  category: string;
  slug: string;
  title: string;
  excerpt: string;
  articleSlug?: string;
  sectionBasename?: string;
};

export type IgDraft = {
  id: string;
  category: string;
  slug: string;
  status: string;
  imageUrl: string;
  pageUrl: string;
  author: string;
  authorLink: string;
  hashtags: string[];
  caption: string;
  permalink?: string;
  facebookPermalink?: string;
  scheduledFor?: string;
  reelStatus?: "skip" | "todo" | "done";
  reelNotes?: string;
  updatedAt?: string;
  publishedAt?: string;
};

type ScheduleSlot = { date: string; category: string; slug: string };
type ReelSeed = {
  category: string;
  slug: string;
  status: "skip" | "todo" | "done";
  notes: string;
};

type IgLib = {
  loadGuides: () => IgGuide[];
  loadSectionGuides: () => IgGuide[];
  sectionExpandedArticleIds: () => Set<string>;
  buildDraft: (guide: IgGuide) => IgDraft;
  readQueue: () => Promise<{ items: IgDraft[] }>;
  publishDraft: (item: IgDraft) => Promise<{ permalink: string; facebookPermalink: string }>;
  ensureScheduleSeeded: (slots: readonly ScheduleSlot[]) => Promise<void>;
  ensureReelSeeded: (seeds: readonly ReelSeed[]) => Promise<void>;
  ensureSectionPostsSeeded: (startISO?: string) => Promise<{ created: number; total: number }>;
  updateScheduledFor: (id: string, date: string) => Promise<void>;
  updateReel: (id: string, reelStatus: string, reelNotes: string) => Promise<void>;
  markAsPublished: (id: string, publishedAtIso?: string) => Promise<void>;
  markAsDraft: (id: string) => Promise<void>;
};

export function adminSecret() {
  return process.env.INSTAGRAM_ADMIN_SECRET?.trim() ?? "";
}

function signature(secret: string) {
  return createHmac("sha256", secret).update("instagram-admin").digest("hex");
}

export async function isAdmin() {
  const secret = adminSecret();
  if (!secret) return false;
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  const expected = signature(secret);
  if (value.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export function adminCookie(secret: string) {
  return {
    name: COOKIE,
    value: signature(secret),
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.NODE_ENV === "production",
      path: "/admin",
      maxAge: 60 * 60 * 24 * 14,
    },
  };
}

function expandedArticleIds(): Set<string> {
  const ids = new Set<string>();
  for (const source of sectionSources) {
    if (source.slug === "*") {
      const cat = source.category as Category;
      for (const guide of guidesByCategory[cat] || []) {
        ids.add(`${source.category}/${guide.slug}`);
      }
      continue;
    }
    ids.add(`${source.category}/${source.slug}`);
  }
  return ids;
}

/** Lista guide per admin: niente lettura di .ts dal filesystem (Vercel). */
function guideList(sectionGuides: IgGuide[]): IgGuide[] {
  const expanded = expandedArticleIds();
  const guides: IgGuide[] = (Object.keys(guidesByCategory) as Category[]).flatMap((category) =>
    guidesByCategory[category]
      .filter((guide) => !expanded.has(`${category}/${guide.slug}`))
      .map((guide) => ({
        category,
        slug: guide.slug,
        title: guide.title.it,
        excerpt: guide.excerpt.it,
      }))
  );

  guides.push(...sectionGuides);

  for (const item of standalonePosts) {
    guides.push({
      category: item.category,
      slug: item.slug,
      title: item.title,
      excerpt: item.excerpt,
      articleSlug: item.articleSlug,
      sectionBasename: item.sectionBasename,
    });
  }
  return guides;
}

export async function igLib(): Promise<IgLib> {
  const lib = (await import("@/scripts/ig-lib.mjs")) as IgLib;
  const sectionGuides = lib.loadSectionGuides();
  return {
    ...lib,
    loadGuides: () => guideList(sectionGuides),
  };
}
