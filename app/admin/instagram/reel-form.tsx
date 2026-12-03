import { updateReel } from "./actions";

const LABELS: Record<string, string> = {
  skip: "No Reel",
  todo: "Da fare",
  done: "Fatto",
};

export function ReelForm({
  id,
  status,
  notes,
  compact = false,
}: {
  id: string;
  status: string;
  notes: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <form action={updateReel} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="reelNotes" value={notes || ""} />
        <select
          name="reelStatus"
          defaultValue={status || "skip"}
          aria-label="Stato Reel"
          className="rounded border border-slate/20 bg-white px-2 py-1 text-xs"
        >
          <option value="skip">{LABELS.skip}</option>
          <option value="todo">{LABELS.todo}</option>
          <option value="done">{LABELS.done}</option>
        </select>
        <button type="submit" className="rounded bg-mare px-2 py-1 text-xs text-white">
          Salva Reel
        </button>
      </form>
    );
  }

  return (
    <form
      action={updateReel}
      className="mt-4 space-y-3 rounded-lg border border-slate/15 bg-white/60 p-4"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value="detail" />
      <p className="text-sm font-medium text-mare">Reel (manuale)</p>
      <p className="text-xs text-slate/60">
        Nessuna pubblicazione automatica: monti tu il video, poi segni “Fatto”.
      </p>
      <label className="block text-xs text-slate/70">
        Stato
        <select
          name="reelStatus"
          defaultValue={status || "skip"}
          className="mt-1 block w-full max-w-xs rounded border border-slate/20 bg-white px-2 py-1.5 text-sm"
        >
          <option value="skip">{LABELS.skip}</option>
          <option value="todo">{LABELS.todo}</option>
          <option value="done">{LABELS.done}</option>
        </select>
      </label>
      <label className="block text-xs text-slate/70">
        Note montaggio
        <textarea
          name="reelNotes"
          rows={3}
          defaultValue={notes || ""}
          placeholder="Hook, shot, CTA…"
          className="mt-1 w-full rounded border border-slate/20 bg-white px-2 py-1.5 text-sm"
        />
      </label>
      <button type="submit" className="rounded bg-mare px-3 py-1.5 text-sm text-white">
        Salva Reel
      </button>
    </form>
  );
}

export function ReelBadge({ status }: { status?: string }) {
  if (!status || status === "skip") return null;
  return (
    <span
      className={
        status === "done"
          ? "inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
          : "inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
      }
    >
      Reel {status === "done" ? "fatto" : "da fare"}
    </span>
  );
}
