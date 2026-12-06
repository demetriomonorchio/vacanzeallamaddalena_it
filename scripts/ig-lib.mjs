import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import imageRels from "../data/image-index.json" with { type: "json" };
import standalonePosts from "../data/instagram-standalone.json" with { type: "json" };
import sectionSources from "../data/instagram-section-sources.json" with { type: "json" };

const IMAGE_RELS = new Set(imageRels);

export const SITE = "https://vacanzeallamaddalena.it";

let sqlClient = null;
let tableReady = false;

function getSql() {
  if (!sqlClient) sqlClient = neon(readEnv("DATABASE_URL"));
  return sqlClient;
}

async function readyDb() {
  if (tableReady) return;
  await ensureInstagramTable();
  tableReady = true;
}

function toDateOnly(value) {
  if (!value) return undefined;
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : undefined;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return undefined;
}

function rowToItem(row) {
  return {
    id: row.id,
    category: row.category,
    slug: row.slug,
    status: row.status,
    imageUrl: row.image_url || "",
    pageUrl: row.page_url || "",
    author: row.author || "",
    authorLink: row.author_link || "",
    hashtags: Array.isArray(row.hashtags) ? row.hashtags : [],
    caption: row.caption || "",
    permalink: row.permalink || undefined,
    facebookPermalink: row.facebook_permalink || undefined,
    scheduledFor: toDateOnly(row.scheduled_for),
    reelStatus: row.reel_status || "skip",
    reelNotes: row.reel_notes || "",
    publishedAt: row.published_at
      ? new Date(row.published_at).toISOString()
      : undefined,
    updatedAt: row.updated_at
      ? new Date(row.updated_at).toISOString()
      : undefined,
  };
}

export async function ensureInstagramTable() {
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS instagram_posts (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      slug TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      image_url TEXT,
      page_url TEXT,
      author TEXT,
      author_link TEXT,
      hashtags JSONB NOT NULL DEFAULT '[]'::jsonb,
      caption TEXT,
      permalink TEXT,
      facebook_permalink TEXT,
      scheduled_for DATE,
      reel_status TEXT NOT NULL DEFAULT 'skip',
      reel_notes TEXT,
      published_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS scheduled_for DATE`;
  await sql`ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS reel_status TEXT NOT NULL DEFAULT 'skip'`;
  await sql`ALTER TABLE instagram_posts ADD COLUMN IF NOT EXISTS reel_notes TEXT`;
}

const CATEGORY_TAG = {
  isole: "#ArcipelagoDiLaMaddalena",
  attivita: "#VacanzeInSardegna",
  guida: "#MareSardegna",
  utilities: "#VacanzeInSardegna",
  consapevolezza: "#TurismoConsapevole",
};

export function isStandaloneGuide(guide) {
  return guide?.category === "consapevolezza";
}

/** Post generato da una sezione ## (slug: articolo--basename). */
export function parseSectionSlug(slug) {
  const idx = String(slug || "").indexOf("--");
  if (idx <= 0) return null;
  return {
    articleSlug: slug.slice(0, idx),
    sectionBasename: slug.slice(idx + 2),
  };
}

export function isSectionGuide(guide) {
  if (guide?.articleSlug && guide?.sectionBasename) return true;
  if (isStandaloneGuide(guide) && standaloneMeta(guide.slug)?.sectionBasename) return true;
  return Boolean(parseSectionSlug(guide?.slug));
}

export function articleSlugFor(guide) {
  if (guide?.articleSlug) return guide.articleSlug;
  const meta = isStandaloneGuide(guide) ? standaloneMeta(guide.slug) : null;
  if (meta?.articleSlug) return meta.articleSlug;
  const parsed = parseSectionSlug(guide?.slug);
  if (parsed) return parsed.articleSlug;
  return guide.slug;
}

export function sectionBasenameFor(guide) {
  if (guide?.sectionBasename) return guide.sectionBasename;
  const meta = isStandaloneGuide(guide) ? standaloneMeta(guide.slug) : null;
  if (meta?.sectionBasename) return meta.sectionBasename;
  return parseSectionSlug(guide?.slug)?.sectionBasename || null;
}

export function pageUrlFor(guide) {
  if (isStandaloneGuide(guide)) {
    return `${SITE}/it/${articleSlugFor(guide)}`;
  }
  if (isSectionGuide(guide)) {
    return `${SITE}/it/${guide.category}/${articleSlugFor(guide)}`;
  }
  return `${SITE}/it/${guide.category}/${guide.slug}`;
}

export function contentPathFor(guide) {
  if (isStandaloneGuide(guide)) {
    return path.join(process.cwd(), "content", "it", `${articleSlugFor(guide)}.md`);
  }
  if (isSectionGuide(guide)) {
    return path.join(
      process.cwd(),
      "content",
      "it",
      guide.category,
      `${articleSlugFor(guide)}.md`
    );
  }
  return path.join(process.cwd(), "content", "it", guide.category, `${guide.slug}.md`);
}

function standaloneMeta(slug) {
  return standalonePosts.find((item) => item.slug === slug) || null;
}

function displayHeading(heading) {
  return heading.replace(/\s*\|\s*[a-zA-Z0-9][-a-zA-Z0-9]*\s*$/, "").trim();
}

function resolveSectionSourceArticles() {
  const articles = [];
  for (const source of sectionSources) {
    if (source.slug === "*") {
      const dir = path.join(process.cwd(), "content", "it", source.category);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith(".md")) continue;
        articles.push({ category: source.category, slug: file.replace(/\.md$/, "") });
      }
      continue;
    }
    articles.push({ category: source.category, slug: source.slug });
  }
  return articles;
}

/** Articoli espansi in post-per-sezione (niente bozza “intera” in admin). */
export function sectionExpandedArticleIds() {
  return new Set(resolveSectionSourceArticles().map((a) => `${a.category}/${a.slug}`));
}

export function loadSectionGuides() {
  const guides = [];
  for (const article of resolveSectionSourceArticles()) {
    const mdPath = path.join(
      process.cwd(),
      "content",
      "it",
      article.category,
      `${article.slug}.md`
    );
    if (!fs.existsSync(mdPath)) continue;
    const raw = fs.readFileSync(mdPath, "utf8");
    for (const section of listSections(raw)) {
      if (!findImage(article.category, article.slug, section.basename)) continue;
      guides.push({
        category: article.category,
        slug: `${article.slug}--${section.basename}`,
        articleSlug: article.slug,
        sectionBasename: section.basename,
        title: displayHeading(section.heading),
        excerpt: section.paragraph.slice(0, 220),
      });
    }
  }
  return guides;
}

/** Mar/sab a partire da startISO (es. 2027-01-17). */
export function nextPublishDates(startISO, count) {
  const dates = [];
  const [y, m, d] = startISO.split("-").map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d, 12));
  while (dates.length < count) {
    const day = cursor.getUTCDay(); // 0 dom … 6 sab
    if (day === 2 || day === 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

/** Estrae sezioni ## con paragrafo guida (prima del blocco liste) e basename immagine. */
export function listSections(raw) {
  const body = raw.replace(/^---[\s\S]*?---/, "");
  const lines = body.split(/\r?\n/);
  const sections = [];
  let heading = "";
  let paragraph = [];
  let stopped = false;

  const flush = () => {
    if (!heading) return;
    const text = paragraph.join(" ").trim();
    const basename = imageBasename(heading);
    if (text && basename) {
      sections.push({ heading, paragraph: text, basename });
    }
    paragraph = [];
    stopped = false;
  };

  for (const line of lines) {
    if (line.startsWith("# ")) continue;
    if (line.startsWith("## ")) {
      flush();
      heading = line.slice(3).trim();
      continue;
    }
    if (!heading || stopped) continue;
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("### ") || trimmed.startsWith(">") || trimmed.startsWith("|")) {
      if (paragraph.length) stopped = true;
      continue;
    }
    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      if (paragraph.length) stopped = true;
      continue;
    }
    paragraph.push(trimmed);
    // un paragrafo guida basta per il caption IG
    if (paragraph.length >= 2) stopped = true;
  }
  flush();
  return sections;
}

function sectionForGuide(raw, guide) {
  const sections = listSections(raw);
  const wantedRaw = sectionBasenameFor(guide);
  if (!wantedRaw) return sections[0] || null;
  const wanted = wantedRaw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const hit =
    sections.find((section) => {
      const base = section.basename
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase();
      return base === wanted || base.startsWith(wanted) || wanted.startsWith(base);
    }) || null;
  return hit || sections[0] || null;
}

const FILL_TAGS = [
  "#LaMaddalena",
  "#Gallura",
  "#Sardegna",
  "#MareSardegna",
  "#VacanzeInSardegna",
  "#SardegnaDaScoprire",
];

const PLACE_PATTERNS = [
  /\bCala\s+[A-ZÀ-Ý][\p{L}'’]+/gu,
  /\bPunta\s+[A-ZÀ-Ý][\p{L}'’]+/gu,
  /\bPorto\s+[A-ZÀ-Ý][\p{L}'’]+/gu,
  /\bPasso\s+della\s+[A-ZÀ-Ý][\p{L}'’]+/gu,
  /\bGuardia\s+Vecchia\b/gu,
  /\bSanto\s+Stefano\b/gu,
  /\bSanta\s+Maria\b/gu,
  /\bBocche\s+di\s+Bonifacio\b/gu,
  /\bSecca\s+di\s+[A-ZÀ-Ý][\p{L}'’]+/gu,
  /\bSpiaggia\s+Rosa\b/gu,
  /\b(?:Caprera|Budelli|Spargi|Razzoli|Stagnali|Palau)\b/gu,
];

export function toHashtag(phrase) {
  const words = phrase
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
  return `#${words.join("")}`;
}

/** Luoghi nell'excerpt, nell'ordine in cui compaiono. */
export function placesFromExcerpt(excerpt) {
  const found = [];
  for (const pattern of PLACE_PATTERNS) {
    for (const match of excerpt.matchAll(pattern)) {
      found.push({ index: match.index ?? 0, phrase: match[0] });
    }
  }
  found.sort((a, b) => a.index - b.index);
  const tags = [];
  for (const item of found) {
    const tag = toHashtag(item.phrase);
    if (!tags.includes(tag)) tags.push(tag);
  }
  return tags.slice(0, 3);
}

/** Massimo 8: luoghi, tag di categoria, poi lista fissa. */
export function buildHashtags(excerpt, category) {
  const tags = [];
  const seen = new Set();
  const add = (tag) => {
    if (!tag || seen.has(tag) || tags.length >= 8) return;
    seen.add(tag);
    tags.push(tag);
  };
  for (const tag of placesFromExcerpt(excerpt)) add(tag);
  add(CATEGORY_TAG[category]);
  for (const tag of FILL_TAGS) add(tag);
  return tags;
}

export function loadGuides() {
  const src = fs.readFileSync(
    path.join(process.cwd(), "lib", "categories.ts"),
    "utf8"
  );
  const start = src.indexOf("export const guidesByCategory");
  const end = src.indexOf("export const apartments");
  const block = src.slice(start, end === -1 ? undefined : end);
  const categories = ["isole", "attivita", "guida", "utilities"];
  const guides = [];
  const expanded = sectionExpandedArticleIds();

  for (let i = 0; i < categories.length; i++) {
    const category = categories[i];
    const from = block.indexOf(`\n  ${category}: [`);
    const to =
      i + 1 < categories.length
        ? block.indexOf(`\n  ${categories[i + 1]}: [`)
        : block.length;
    const slice = block.slice(from, to);
    const re =
      /slug:\s*"([^"]+)"[\s\S]*?title:\s*\{\s*it:\s*"((?:\\.|[^"\\])*)"[\s\S]*?excerpt:\s*\{\s*it:\s*"((?:\\.|[^"\\])*)"/g;
    for (const match of slice.matchAll(re)) {
      const id = `${category}/${match[1]}`;
      if (expanded.has(id)) continue;
      guides.push({
        category,
        slug: match[1],
        title: match[2],
        excerpt: match[3],
      });
    }
  }

  guides.push(...loadSectionGuides());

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

/**
 * Crea/data i post sezione (Caprera, attività, guida) senza sovrascrivere
 * date già presenti. Rimuove bozze “articolo intero” non pubblicate.
 */
export async function ensureSectionPostsSeeded(startISO = "2027-01-17") {
  const sectionGuides = loadSectionGuides();
  const queue = await readQueue();
  const byId = new Map(queue.items.map((item) => [item.id, item]));
  const expanded = sectionExpandedArticleIds();

  for (const id of expanded) {
    const existing = byId.get(id);
    if (existing && existing.status !== "published") {
      const sql = getSql();
      await readyDb();
      await sql`DELETE FROM instagram_posts WHERE id = ${id} AND status <> 'published'`;
    }
  }

  const missing = [];
  for (const guide of sectionGuides) {
    const id = `${guide.category}/${guide.slug}`;
    const existing = byId.get(id);
    if (existing?.scheduledFor) continue;
    missing.push(guide);
  }

  const dates = nextPublishDates(startISO, missing.length);
  for (let i = 0; i < missing.length; i++) {
    const guide = missing[i];
    const id = `${guide.category}/${guide.slug}`;
    await saveQueueItem({
      id,
      category: guide.category,
      slug: guide.slug,
      status: "draft",
      scheduledFor: dates[i],
      imageUrl: "",
      pageUrl: pageUrlFor(guide),
      author: "",
      authorLink: "",
      hashtags: [],
      caption: "",
      updatedAt: new Date().toISOString(),
    });
  }
  return { created: missing.length, total: sectionGuides.length };
}

export function resolveGuide(arg) {
  const guides = loadGuides();
  if (!arg) {
    throw new Error("Indica la guida, ad esempio: la-maddalena oppure isole/la-maddalena");
  }
  if (arg.includes("/")) {
    const [category, slug] = arg.split("/");
    const guide = guides.find((g) => g.category === category && g.slug === slug);
    if (!guide) throw new Error(`Guida non trovata: ${arg}`);
    return guide;
  }
  const matches = guides.filter((g) => g.slug === arg);
  if (matches.length === 0) throw new Error(`Guida non trovata: ${arg}`);
  if (matches.length > 1) {
    const choices = matches.map((g) => `${g.category}/${g.slug}`).join(" oppure ");
    throw new Error(`Slug ambiguo. Usa ${choices}`);
  }
  return matches[0];
}

export function parseFrontmatter(raw) {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const opening = lines.findIndex((line) => line.trim() === "---");
  if (opening === -1) return {};
  const closing = lines.findIndex((line, i) => i > opening && line.trim() === "---");
  if (closing === -1) return {};

  const result = { polaroid: {} };
  for (const line of lines.slice(opening + 1, closing)) {
    const match = line.match(
      /^([a-zA-Z0-9_.-]+)\s*:\s*(?:"([^"]*)"|'([^']*)'|(.*))\s*$/
    );
    if (!match) continue;
    const key = match[1];
    const value = (match[2] ?? match[3] ?? match[4] ?? "").trim();
    if (key === "author") result.author = value;
    if (key === "authorLink") result.authorLink = value;
    if (key.startsWith("polaroidAuthor.")) {
      const basename = key.slice("polaroidAuthor.".length).trim().toLowerCase();
      result.polaroid[basename] ??= {};
      result.polaroid[basename].author = value;
    }
    if (key.startsWith("polaroidAuthorLink.")) {
      const basename = key.slice("polaroidAuthorLink.".length).trim().toLowerCase();
      result.polaroid[basename] ??= {};
      result.polaroid[basename].authorLink = value;
    }
  }
  return result;
}

function slugifyTitle(title) {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .trim()
    .replace(/\s+/g, "-");
}

function imageBasename(heading) {
  const trimmed = heading.trim();
  const pipe = trimmed.match(/^(.+?)\s*\|\s*([a-zA-Z0-9][-a-zA-Z0-9]*)\s*$/);
  const display = pipe ? pipe[1].trim() : trimmed;
  const imgName = pipe ? pipe[2].trim().toLowerCase() : "";
  if (imgName) {
    return imgName
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9-]/gi, "")
      .replace(/^-+|-+$/g, "");
  }
  const words = display.trim().split(/\s+/).filter(Boolean).slice(0, 3).join(" ");
  return slugifyTitle(words);
}

export function firstSection(raw) {
  const body = raw.replace(/^---[\s\S]*?---/, "");
  const lines = body.split(/\r?\n/);
  let heading = "";
  const paragraph = [];
  let started = false;

  for (const line of lines) {
    if (line.startsWith("# ")) continue;
    if (line.startsWith("## ")) {
      if (!heading) {
        heading = line.slice(3).trim();
        continue;
      }
      break;
    }
    if (!heading) continue;
    if (line.trim() === "") {
      if (started) break;
      continue;
    }
    started = true;
    paragraph.push(line.trim());
  }

  return { heading, paragraph: paragraph.join(" "), basename: heading ? imageBasename(heading) : "" };
}

export function findImage(category, slug, basename) {
  for (const ext of ["webp", "png", "jpg", "jpeg"]) {
    const rel = `/images/${category}/${slug}/${basename}.${ext}`;
    const abs = path.join(process.cwd(), "public", rel);
    if (fs.existsSync(abs) || IMAGE_RELS.has(rel)) return `${SITE}${rel}`;
  }
  return null;
}

function findGuideImage(guide, basename) {
  const meta = isStandaloneGuide(guide) ? standaloneMeta(guide.slug) : null;
  const folder = meta?.imageFolder;
  const preferred = meta?.imageBasename;
  if (preferred) {
    const preferredUrl = folder
      ? findImage(folder[0], folder[1], preferred)
      : findImage(guide.category, articleSlugFor(guide), preferred);
    if (preferredUrl) return preferredUrl;
  }
  if (folder) return findImage(folder[0], folder[1], basename);
  if (isSectionGuide(guide)) {
    return findImage(guide.category, articleSlugFor(guide), basename);
  }
  return findImage(guide.category, guide.slug, basename);
}

export function buildCaption({ title, paragraph, pageUrl, author, authorLink, hashtags }) {
  const lines = [title, "", paragraph, "", "Guida completa:", pageUrl];
  if (author) {
    lines.push("", `Foto di ${author}`);
    if (authorLink) lines.push(authorLink);
  }
  lines.push("", hashtags.join(" "));
  return lines.join("\n");
}

export async function readQueue() {
  await readyDb();
  const sql = getSql();
  const rows = await sql`
    SELECT
      id, category, slug, status, image_url, page_url, author, author_link,
      hashtags, caption, permalink, facebook_permalink, scheduled_for,
      reel_status, reel_notes, published_at, updated_at
    FROM instagram_posts
    ORDER BY scheduled_for ASC NULLS LAST, COALESCE(published_at, updated_at) DESC
  `;
  return { items: rows.map(rowToItem) };
}

export async function writeQueue(queue) {
  for (const item of queue.items || []) {
    await saveQueueItem(item);
  }
}

export async function saveQueueItem(item) {
  await readyDb();
  const sql = getSql();
  const hashtags = JSON.stringify(item.hashtags || []);
  const hasReelStatus = Object.hasOwn(item, "reelStatus") && item.reelStatus != null;
  const hasReelNotes = Object.hasOwn(item, "reelNotes");
  await sql`
    INSERT INTO instagram_posts (
      id, category, slug, status, image_url, page_url, author, author_link,
      hashtags, caption, permalink, facebook_permalink, scheduled_for,
      reel_status, reel_notes, published_at, updated_at
    ) VALUES (
      ${item.id},
      ${item.category},
      ${item.slug},
      ${item.status || "draft"},
      ${item.imageUrl || null},
      ${item.pageUrl || null},
      ${item.author || null},
      ${item.authorLink || null},
      ${hashtags}::jsonb,
      ${item.caption || null},
      ${item.permalink || null},
      ${item.facebookPermalink || null},
      ${item.scheduledFor || null},
      ${hasReelStatus ? item.reelStatus : "skip"},
      ${hasReelNotes ? item.reelNotes || null : null},
      ${item.publishedAt ? new Date(item.publishedAt) : null},
      ${item.updatedAt ? new Date(item.updatedAt) : new Date()}
    )
    ON CONFLICT (id) DO UPDATE SET
      category = EXCLUDED.category,
      slug = EXCLUDED.slug,
      status = EXCLUDED.status,
      image_url = EXCLUDED.image_url,
      page_url = EXCLUDED.page_url,
      author = EXCLUDED.author,
      author_link = EXCLUDED.author_link,
      hashtags = EXCLUDED.hashtags,
      caption = EXCLUDED.caption,
      permalink = EXCLUDED.permalink,
      facebook_permalink = EXCLUDED.facebook_permalink,
      scheduled_for = COALESCE(EXCLUDED.scheduled_for, instagram_posts.scheduled_for),
      reel_status = CASE WHEN ${hasReelStatus} THEN EXCLUDED.reel_status ELSE instagram_posts.reel_status END,
      reel_notes = CASE WHEN ${hasReelNotes} THEN EXCLUDED.reel_notes ELSE instagram_posts.reel_notes END,
      published_at = EXCLUDED.published_at,
      updated_at = EXCLUDED.updated_at
  `;
}

/** Imposta/aggiorna solo la data pianificata. */
export async function updateScheduledFor(id, date) {
  await readyDb();
  const [category, slug] = String(id).split("/");
  if (!category || !slug) throw new Error(`Id non valido: ${id}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Data non valida: ${date}`);

  const sql = getSql();
  await sql`
    INSERT INTO instagram_posts (id, category, slug, status, scheduled_for, updated_at)
    VALUES (${id}, ${category}, ${slug}, 'draft', ${date}, NOW())
    ON CONFLICT (id) DO UPDATE SET
      scheduled_for = EXCLUDED.scheduled_for,
      updated_at = NOW()
  `;
}

/** Segna pubblicato a mano (già uscito su IG/FB, senza richiamare l'API). */
export async function markAsPublished(id, publishedAtIso) {
  await readyDb();
  const [category, slug] = String(id).split("/");
  if (!category || !slug) throw new Error(`Id non valido: ${id}`);
  const publishedAt = publishedAtIso ? new Date(publishedAtIso) : new Date();
  if (Number.isNaN(publishedAt.getTime())) throw new Error(`Data non valida: ${publishedAtIso}`);

  const sql = getSql();
  await sql`
    INSERT INTO instagram_posts (id, category, slug, status, published_at, scheduled_for, updated_at)
    VALUES (
      ${id},
      ${category},
      ${slug},
      'published',
      ${publishedAt},
      ${publishedAt.toISOString().slice(0, 10)},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      status = 'published',
      published_at = EXCLUDED.published_at,
      scheduled_for = COALESCE(instagram_posts.scheduled_for, EXCLUDED.scheduled_for),
      updated_at = NOW()
  `;
}

/** Torna a bozza (utile se segnato per errore). Pulisce anche i permalink. */
export async function markAsDraft(id) {
  await readyDb();
  const [category, slug] = String(id).split("/");
  if (!category || !slug) throw new Error(`Id non valido: ${id}`);

  const sql = getSql();
  await sql`
    INSERT INTO instagram_posts (id, category, slug, status, published_at, permalink, facebook_permalink, updated_at)
    VALUES (${id}, ${category}, ${slug}, 'draft', NULL, NULL, NULL, NOW())
    ON CONFLICT (id) DO UPDATE SET
      status = 'draft',
      published_at = NULL,
      permalink = NULL,
      facebook_permalink = NULL,
      updated_at = NOW()
  `;
}

/**
 * Rimuove permalink IG/FB ereditati da altri post (stesso URL su id diversi).
 * Tiene il link solo sul post “proprietario” più vecchio / articolo intero.
 */
export async function clearStolenNetworkLinks() {
  await readyDb();
  const sql = getSql();
  const rows = await sql`
    SELECT id, permalink, facebook_permalink, published_at, updated_at
    FROM instagram_posts
    WHERE permalink IS NOT NULL OR facebook_permalink IS NOT NULL
  `;

  const byIg = new Map();
  const byFb = new Map();
  for (const row of rows) {
    if (row.permalink) {
      const list = byIg.get(row.permalink) || [];
      list.push(row);
      byIg.set(row.permalink, list);
    }
    if (row.facebook_permalink) {
      const list = byFb.get(row.facebook_permalink) || [];
      list.push(row);
      byFb.set(row.facebook_permalink, list);
    }
  }

  const ownerKey = (row) => {
    // Preferisci articolo intero (senza --) e published_at più vecchio.
    const section = row.id.includes("--") ? 1 : 0;
    const t = row.published_at ? new Date(row.published_at).getTime() : Number.MAX_SAFE_INTEGER;
    return `${section}:${t}:${row.id}`;
  };

  let cleared = 0;
  for (const [, list] of byIg) {
    if (list.length < 2) continue;
    list.sort((a, b) => ownerKey(a).localeCompare(ownerKey(b)));
    const owner = list[0];
    for (const row of list.slice(1)) {
      await sql`
        UPDATE instagram_posts
        SET permalink = NULL, updated_at = NOW()
        WHERE id = ${row.id}
      `;
      cleared += 1;
      console.log(`IG link tolto da ${row.id} (resta su ${owner.id})`);
    }
  }
  for (const [, list] of byFb) {
    if (list.length < 2) continue;
    list.sort((a, b) => ownerKey(a).localeCompare(ownerKey(b)));
    const owner = list[0];
    for (const row of list.slice(1)) {
      await sql`
        UPDATE instagram_posts
        SET facebook_permalink = NULL, updated_at = NOW()
        WHERE id = ${row.id}
      `;
      cleared += 1;
      console.log(`FB link tolto da ${row.id} (resta su ${owner.id})`);
    }
  }
  return { cleared };
}

/**
 * Seed una tantum: crea bozze / completa scheduled_for dalle date legacy
 * senza sovrascrivere date già presenti in DB.
 */
export async function ensureScheduleSeeded(slots) {
  const queue = await readQueue();
  const byId = new Map(queue.items.map((item) => [item.id, item]));

  for (const slot of slots) {
    const id = `${slot.category}/${slot.slug}`;
    const existing = byId.get(id);
    if (existing?.scheduledFor) continue;

    if (existing) {
      await updateScheduledFor(id, slot.date);
      continue;
    }

    await saveQueueItem({
      id,
      category: slot.category,
      slug: slot.slug,
      status: "draft",
      scheduledFor: slot.date,
      imageUrl: "",
      pageUrl: pageUrlFor(slot),
      author: "",
      authorLink: "",
      hashtags: [],
      caption: "",
      updatedAt: new Date().toISOString(),
    });
  }
}

const REEL_STATUSES = new Set(["skip", "todo", "done"]);

/** Aggiorna solo stato/note Reel (nessuna pubblicazione automatica). */
export async function updateReel(id, reelStatus, reelNotes) {
  await readyDb();
  const [category, slug] = String(id).split("/");
  if (!category || !slug) throw new Error(`Id non valido: ${id}`);
  if (!REEL_STATUSES.has(reelStatus)) throw new Error(`Stato Reel non valido: ${reelStatus}`);

  const sql = getSql();
  const notes = String(reelNotes ?? "").trim() || null;
  await sql`
    INSERT INTO instagram_posts (id, category, slug, status, reel_status, reel_notes, updated_at)
    VALUES (${id}, ${category}, ${slug}, 'draft', ${reelStatus}, ${notes}, NOW())
    ON CONFLICT (id) DO UPDATE SET
      reel_status = EXCLUDED.reel_status,
      reel_notes = EXCLUDED.reel_notes,
      updated_at = NOW()
  `;
}

/**
 * Seed Reel: applica status/notes solo se la riga non ha ancora note
 * e lo status è ancora il default skip (non sovrascrive scelte utente).
 */
export async function ensureReelSeeded(seeds) {
  const queue = await readQueue();
  const byId = new Map(queue.items.map((item) => [item.id, item]));

  for (const seed of seeds) {
    const id = `${seed.category}/${seed.slug}`;
    const existing = byId.get(id);
    if (!existing) {
      await saveQueueItem({
        id,
        category: seed.category,
        slug: seed.slug,
        status: "draft",
        reelStatus: seed.status,
        reelNotes: seed.notes || "",
        imageUrl: "",
        pageUrl: pageUrlFor(seed),
        author: "",
        authorLink: "",
        hashtags: [],
        caption: "",
        updatedAt: new Date().toISOString(),
      });
      continue;
    }
    const untouched = (!existing.reelNotes || existing.reelNotes === "") && existing.reelStatus === "skip";
    if (!untouched) continue;
    if (seed.status === "skip" && !seed.notes) continue;
    await updateReel(id, seed.status, seed.notes || "");
  }
}

export function readEnv(name) {
  const fromProcess = process.env[name]?.trim();
  if (fromProcess) return fromProcess;
  const file = path.join(process.cwd(), ".env");
  if (!fs.existsSync(file)) throw new Error(`Manca ${name}`);
  const line = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .find((row) => row.startsWith(`${name}=`));
  if (!line) throw new Error(`Manca ${name} in .env`);
  return line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "");
}

export function buildDraft(guide) {
  const mdPath = contentPathFor(guide);
  if (!fs.existsSync(mdPath)) {
    throw new Error(`File non trovato: ${path.relative(process.cwd(), mdPath)}`);
  }
  const raw = fs.readFileSync(mdPath, "utf8");
  const section =
    isStandaloneGuide(guide) || isSectionGuide(guide)
      ? sectionForGuide(raw, guide)
      : firstSection(raw);
  if (!section?.paragraph || !section?.basename) {
    throw new Error("Nella guida manca il primo paragrafo o il primo titolo di sezione.");
  }
  const imageUrl = findGuideImage(guide, section.basename);
  if (!imageUrl) throw new Error(`Foto non trovata per ${section.basename}`);

  const meta = parseFrontmatter(raw);
  const creditKeys = Object.keys(meta.polaroid || {});
  const credit =
    meta.polaroid[section.basename] ||
    meta.polaroid[
      creditKeys.find((key) => {
        const a = key.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
        const b = section.basename.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
        return a === b || a.startsWith(b) || b.startsWith(a);
      }) || ""
    ] ||
    {};
  const author = credit.author || meta.author || "";
  const authorLink = credit.authorLink || meta.authorLink || "";
  const hashtags = buildHashtags(guide.excerpt, guide.category);
  const pageUrl = pageUrlFor(guide);
  const paragraph = section.paragraph
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^[-*]\s+/gm, "")
    .replace(/^\d+\.\s+/gm, "");
  const caption = buildCaption({
    title: guide.title,
    paragraph: paragraph.slice(0, 900),
    pageUrl,
    author,
    authorLink,
    hashtags,
  });

  return {
    id: `${guide.category}/${guide.slug}`,
    category: guide.category,
    slug: guide.slug,
    status: "draft",
    imageUrl,
    pageUrl,
    author,
    authorLink,
    hashtags,
    caption,
    updatedAt: new Date().toISOString(),
  };
}

function apiError(payload) {
  if (!payload?.error) return "errore Instagram";
  return [payload.error.code, payload.error.message].filter(Boolean).join(" | ");
}

/** Match stretto: URL pagina + prima riga caption (evita sezioni che condividono pageUrl). */
function captionMatchesPost(caption, pageUrl, titleLine) {
  const text = caption || "";
  if (!pageUrl || !text.includes(pageUrl)) return false;
  if (!titleLine) return true;
  const first = text.split("\n")[0].trim();
  return first === titleLine.trim() || text.startsWith(`${titleLine.trim()}\n`);
}

async function findInstagramPermalink(pageUrl, titleLine = "") {
  const token = readEnv("INSTAGRAM_ACCESS_TOKEN");
  const userId = readEnv("INSTAGRAM_USER_ID");
  const res = await fetch(
    `https://graph.instagram.com/v21.0/${userId}/media?fields=caption,permalink&limit=25`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const json = await res.json();
  if (json.error) return "";
  const hit = (json.data || []).find((row) =>
    captionMatchesPost(row.caption, pageUrl, titleLine)
  );
  return hit?.permalink || "";
}

async function findFacebookPermalink(pageUrl, titleLine = "") {
  const pageId = readEnv("FACEBOOK_PAGE_ID");
  const token = readEnv("FACEBOOK_PAGE_ACCESS_TOKEN");
  const res = await fetch(
    `https://graph.facebook.com/v21.0/${pageId}/published_posts?fields=message,permalink_url&limit=15`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const json = await res.json();
  if (json.error) return "";
  const hit = (json.data || []).find((row) =>
    captionMatchesPost(row.message, pageUrl, titleLine)
  );
  return hit?.permalink_url || "";
}

async function publishInstagram(item) {
  const token = readEnv("INSTAGRAM_ACCESS_TOKEN");
  const userId = readEnv("INSTAGRAM_USER_ID");
  const createRes = await fetch(`https://graph.instagram.com/v21.0/${userId}/media`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      image_url: item.imageUrl,
      caption: item.caption,
      alt_text: item.author
        ? `${item.caption.split("\n")[0]}. Foto di ${item.author}`
        : item.caption.split("\n")[0],
    }),
  });
  const created = await createRes.json();
  if (!created.id) throw new Error(apiError(created));

  let status = "";
  for (let i = 0; i < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const statusRes = await fetch(
      `https://graph.instagram.com/v21.0/${created.id}?fields=status_code`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const statusJson = await statusRes.json();
    status = statusJson.status_code || "";
    if (status === "FINISHED" || status === "ERROR" || status === "EXPIRED") break;
  }
  if (status !== "FINISHED") {
    throw new Error(`Contenitore non pronto: ${status || "sconosciuto"}`);
  }

  const publishRes = await fetch(
    `https://graph.instagram.com/v21.0/${userId}/media_publish`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ creation_id: created.id }),
    }
  );
  const published = await publishRes.json();
  if (!published.id) throw new Error(apiError(published));

  const mediaRes = await fetch(
    `https://graph.instagram.com/v21.0/${published.id}?fields=permalink`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const media = await mediaRes.json();
  return media.permalink || published.id;
}

function facebookPostUrl(postId) {
  if (!postId || !postId.includes("_")) return "";
  const [page, post] = postId.split("_");
  return `https://www.facebook.com/${page}/posts/${post}`;
}

async function publishFacebook(item) {
  const pageId = readEnv("FACEBOOK_PAGE_ID");
  const token = readEnv("FACEBOOK_PAGE_ACCESS_TOKEN");
  const res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/photos`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url: item.imageUrl,
      caption: item.caption,
      published: true,
    }),
  });
  const json = await res.json();
  if (json.error || !json.id) throw new Error(apiError(json));
  const permalink = facebookPostUrl(json.post_id);
  if (permalink) return permalink;
  // A volte Graph restituisce solo id foto senza post_id
  if (json.post_id) return `https://www.facebook.com/${json.post_id}`;
  throw new Error("Facebook: post creato ma senza permalink (manca post_id)");
}

/** Segna come pubblicati i post già presenti su IG/FB ma assenti/incompleti nel DB. */
export async function syncPublishedFromNetworks(guides) {
  const queue = await readQueue();
  const byId = new Map(queue.items.map((item) => [item.id, item]));
  const synced = [];

  for (const guide of guides) {
    const id = `${guide.category}/${guide.slug}`;
    const existing = byId.get(id);
    if (existing?.status === "published" && existing.permalink && existing.facebookPermalink) {
      continue;
    }
    const pageUrl = existing?.pageUrl || pageUrlFor(guide);
    const titleLine = (existing?.caption || guide.title || "").split("\n")[0].trim();
    let permalink = existing?.permalink || "";
    let facebookPermalink = existing?.facebookPermalink || "";
    // Match anche sulla prima riga: i post sezione condividono pageUrl con l'articolo intero.
    if (!permalink) permalink = await findInstagramPermalink(pageUrl, titleLine);
    if (!facebookPermalink) facebookPermalink = await findFacebookPermalink(pageUrl, titleLine);
    if (!permalink && !facebookPermalink) continue;

    const publishedAt = existing?.publishedAt || new Date().toISOString();
    await saveQueueItem({
      id,
      category: guide.category,
      slug: guide.slug,
      status: "published",
      imageUrl: existing?.imageUrl || "",
      pageUrl,
      author: existing?.author || "",
      authorLink: existing?.authorLink || "",
      hashtags: existing?.hashtags || [],
      caption: existing?.caption || "",
      permalink: permalink || existing?.permalink || "",
      facebookPermalink: facebookPermalink || existing?.facebookPermalink || "",
      publishedAt,
      updatedAt: new Date().toISOString(),
    });
    synced.push(id);
  }

  return synced;
}

/**
 * Permalink riusabili solo se appartengono a QUESTO id.
 * Se lo stesso link è su un altro post (es. articolo intero), lo scarta:
 * così le sezioni non saltano Instagram riprendendo un post vecchio.
 */
async function reusableNetworkLinks(existing) {
  if (!existing) return { permalink: "", facebookPermalink: "" };

  const queue = await readQueue();
  let permalink = existing.permalink || "";
  let facebookPermalink = existing.facebookPermalink || "";

  if (
    permalink &&
    queue.items.some((row) => row.id !== existing.id && row.permalink === permalink)
  ) {
    permalink = "";
  }
  if (
    facebookPermalink &&
    queue.items.some(
      (row) => row.id !== existing.id && row.facebookPermalink === facebookPermalink
    )
  ) {
    facebookPermalink = "";
  }
  return { permalink, facebookPermalink };
}

export async function publishDraft(item) {
  const queue = await readQueue();
  const existing = queue.items.find((row) => row.id === item.id);
  const reused = await reusableNetworkLinks(existing);

  // Completo solo se abbiamo già entrambi i permalink validi di QUESTO post
  if (existing?.status === "published" && reused.permalink && reused.facebookPermalink) {
    throw new Error(`Già pubblicato: ${reused.permalink}`);
  }

  let permalink = reused.permalink;
  let facebookPermalink = reused.facebookPermalink;
  const publishedAt = existing?.publishedAt || new Date().toISOString();
  const updatedAt = new Date().toISOString();
  const base = {
    ...item,
    scheduledFor: item.scheduledFor || existing?.scheduledFor,
    reelStatus: item.reelStatus || existing?.reelStatus,
    reelNotes: item.reelNotes ?? existing?.reelNotes,
  };

  if (!permalink) {
    permalink = await publishInstagram(item);
    await saveQueueItem({
      ...base,
      status: "published",
      permalink,
      facebookPermalink,
      publishedAt,
      updatedAt,
    });
  }

  if (!facebookPermalink) {
    try {
      facebookPermalink = await publishFacebook(item);
    } catch (error) {
      const message = error instanceof Error ? error.message : "errore Facebook";
      throw new Error(
        `Instagram ok (${permalink}). Facebook non pubblicato: ${message}. Riprova Pubblica per completare FB.`
      );
    }
    await saveQueueItem({
      ...base,
      status: "published",
      permalink,
      facebookPermalink,
      publishedAt,
      updatedAt,
    });
  }

  return { permalink, facebookPermalink };
}
