import { updateScheduleDate } from "./actions";

/** Form server: una riga = una data. */
export function ScheduleDateForm({ id, date }: { id: string; date: string }) {
  return (
    <form action={updateScheduleDate} className="flex shrink-0 items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input
        type="date"
        name="date"
        required
        defaultValue={date || undefined}
        className="rounded-md border border-mare/15 bg-white px-2.5 py-1.5 text-xs text-slate shadow-sm outline-none focus:border-mare/40"
      />
      <button
        type="submit"
        className="rounded-md bg-mare px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-mare/90"
      >
        Salva
      </button>
    </form>
  );
}
