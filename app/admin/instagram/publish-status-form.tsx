import { markDraft, markPublished } from "./actions";

export function PublishStatusForm({
  id,
  published,
  returnTo,
}: {
  id: string;
  published: boolean;
  returnTo?: "detail";
}) {
  if (published) {
    return (
      <form action={markDraft}>
        <input type="hidden" name="id" value={id} />
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
        <button
          type="submit"
          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate/60 ring-1 ring-slate/15 transition hover:bg-white hover:text-mare"
        >
          Torna a bozza
        </button>
      </form>
    );
  }

  return (
    <form action={markPublished}>
      <input type="hidden" name="id" value={id} />
      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
      <button
        type="submit"
        className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-800"
        title="Già uscito su Instagram/Facebook: aggiorna solo lo stato in admin"
      >
        Segna pubblicato
      </button>
    </form>
  );
}
