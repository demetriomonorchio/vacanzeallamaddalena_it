"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LogoutButton } from "./forms";
import { PublishStatusForm } from "./publish-status-form";
import { ReelBadge } from "./reel-form";
import { ScheduleDateForm } from "./schedule-date-form";

export type BoardPost = {
  id: string;
  category: string;
  title: string;
  calendarTitle: string;
  articleSlug: string;
  articleTitle: string;
  articleHref: string;
  scheduledFor?: string;
  publishedAt?: string;
  status: string;
  reelStatus?: string;
  kind: "published" | "late" | "today" | "planned" | "none";
  statusLabel: string;
};

type FilterId = "all" | "todo" | "late" | "today" | "planned" | "published" | "reel";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "Tutti" },
  { id: "todo", label: "Da pubblicare" },
  { id: "late", label: "In ritardo" },
  { id: "today", label: "Oggi" },
  { id: "planned", label: "In programma" },
  { id: "published", label: "Pubblicati" },
  { id: "reel", label: "Reel da fare" },
];

const LABELS: Record<string, string> = {
  isole: "Isole",
  attivita: "Attività",
  guida: "Guida",
  utilities: "Utilità",
  consapevolezza: "Consapevolezza",
};

const SITE_GROUPS = ["isole", "attivita", "guida", "utilities", "consapevolezza"] as const;

function matchesFilter(post: BoardPost, filter: FilterId) {
  if (filter === "all") return true;
  if (filter === "todo") return post.kind !== "published";
  if (filter === "late") return post.kind === "late";
  if (filter === "today") return post.kind === "today";
  if (filter === "planned") return post.kind === "planned";
  if (filter === "published") return post.kind === "published";
  if (filter === "reel") return post.reelStatus === "todo";
  return true;
}

function kindClass(kind: BoardPost["kind"]) {
  if (kind === "published") return "bg-emerald-50/40";
  if (kind === "late") return "bg-rose-50/50";
  if (kind === "today") return "bg-sky-50/50";
  return "bg-white/70 hover:bg-white";
}

function StatusPill({ post }: { post: BoardPost }) {
  const tone =
    post.kind === "published"
      ? "bg-emerald-50 text-emerald-800"
      : post.kind === "late"
        ? "bg-rose-50 text-rose-800"
        : post.kind === "today"
          ? "bg-sky-50 text-sky-900"
          : post.kind === "planned"
            ? "bg-mare/5 text-mare/80"
            : "bg-slate/5 text-slate/50";
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>
      {post.statusLabel}
    </span>
  );
}

function PostRow({ post }: { post: BoardPost }) {
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-3 px-3 py-3 transition ${kindClass(post.kind)}`}
    >
      <div className="min-w-0 flex-1">
        <Link
          href={`/admin/instagram/${post.id}`}
          className="font-medium text-slate hover:text-mare hover:underline"
        >
          {post.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <StatusPill post={post} />
          <ReelBadge status={post.reelStatus} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ScheduleDateForm id={post.id} date={post.scheduledFor ?? ""} />
        <PublishStatusForm id={post.id} published={post.kind === "published"} />
      </div>
    </li>
  );
}

export function AdminBoard({
  posts,
  articleOrderByCategory,
}: {
  posts: BoardPost[];
  articleOrderByCategory: Record<string, string[]>;
}) {
  const [filter, setFilter] = useState<FilterId>("all");

  const counts = useMemo(() => {
    const base: Record<FilterId, number> = {
      all: posts.length,
      todo: 0,
      late: 0,
      today: 0,
      planned: 0,
      published: 0,
      reel: 0,
    };
    for (const post of posts) {
      if (post.kind !== "published") base.todo += 1;
      if (post.kind === "late") base.late += 1;
      if (post.kind === "today") base.today += 1;
      if (post.kind === "planned") base.planned += 1;
      if (post.kind === "published") base.published += 1;
      if (post.reelStatus === "todo") base.reel += 1;
    }
    return base;
  }, [posts]);

  const visible = useMemo(
    () => posts.filter((post) => matchesFilter(post, filter)),
    [posts, filter]
  );

  const calendar = useMemo(
    () =>
      [...visible]
        .filter((post) => post.scheduledFor)
        .sort((a, b) => (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? "")),
    [visible]
  );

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
              Usa i filtri per vedere subito cosa pubblicare. Orario di riferimento 19:00.
            </p>
          </div>
          <LogoutButton />
        </header>

        <div className="sticky top-0 z-20 -mx-6 mt-6 border-b border-mare/10 bg-sabbia/95 px-6 py-3 backdrop-blur">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-mare/50">
            Filtri
          </p>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              const count = counts[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-mare text-white shadow-sm"
                      : "bg-white/90 text-mare ring-1 ring-mare/10 hover:bg-mare/10"
                  }`}
                >
                  {item.label}
                  <span className={`ml-1.5 ${active ? "text-white/80" : "text-slate/45"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate/55">
            Visibili <strong className="text-mare">{visible.length}</strong> su {posts.length}
          </p>
        </div>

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
            const inCategory = visible.filter((post) => post.category === category);
            const order = articleOrderByCategory[category] || [];
            const present = new Set(inCategory.map((post) => post.articleSlug));
            const articles = order.filter((slug) => present.has(slug));
            for (const slug of present) {
              if (!articles.includes(slug)) articles.push(slug);
            }

            if (articles.length === 0) {
              return (
                <section key={category} id={`cat-${category}`} className="scroll-mt-28">
                  <h2 className="font-serif text-3xl text-mare">{LABELS[category]}</h2>
                  <p className="mt-3 text-sm text-slate/50">Nessun post con questo filtro.</p>
                </section>
              );
            }

            return (
              <section key={category} id={`cat-${category}`} className="scroll-mt-28">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <h2 className="font-serif text-3xl text-mare">{LABELS[category]}</h2>
                  <span className="text-xs text-slate/50">{inCategory.length} post</span>
                </div>

                <div className="space-y-4">
                  {articles.map((articleSlug) => {
                    const sections = inCategory.filter(
                      (post) => post.articleSlug === articleSlug
                    );
                    const first = sections[0];
                    return (
                      <article
                        key={`${category}/${articleSlug}`}
                        className="overflow-hidden rounded-2xl bg-white/60 shadow-sm ring-1 ring-mare/10 backdrop-blur-sm"
                      >
                        <div className="border-b border-mare/10 bg-gradient-to-r from-mare/8 to-transparent px-4 py-3">
                          <h3 className="font-serif text-lg text-mare">
                            <Link
                              href={first.articleHref}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              {first.articleTitle}
                            </Link>
                          </h3>
                          <p className="mt-0.5 text-[11px] text-slate/50">
                            {sections.length} post ·{" "}
                            <Link
                              href={first.articleHref}
                              target="_blank"
                              rel="noreferrer"
                              className="text-mare/70 underline-offset-2 hover:underline"
                            >
                              apri articolo
                            </Link>
                          </p>
                        </div>
                        <ul className="divide-y divide-mare/5">
                          {sections.map((post) => (
                            <PostRow key={post.id} post={post} />
                          ))}
                        </ul>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <section id="calendario" className="mt-14 scroll-mt-28 border-t border-mare/10 pt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="font-serif text-3xl text-mare">Calendario</h2>
            <span className="text-xs text-slate/50">ordine per data · filtro attivo</span>
          </div>
          {calendar.length === 0 ? (
            <p className="text-sm text-slate/50">Nessuna data con questo filtro.</p>
          ) : (
            <ul className="overflow-hidden rounded-2xl bg-white/60 shadow-sm ring-1 ring-mare/10">
              {calendar.map((post, index) => (
                <li
                  key={post.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                    index > 0 ? "border-t border-mare/5" : ""
                  } ${kindClass(post.kind)}`}
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/instagram/${post.id}`}
                      className="font-medium text-slate hover:text-mare hover:underline"
                    >
                      {post.calendarTitle}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <StatusPill post={post} />
                      <ReelBadge status={post.reelStatus} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ScheduleDateForm id={post.id} date={post.scheduledFor ?? ""} />
                    <PublishStatusForm id={post.id} published={post.kind === "published"} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
