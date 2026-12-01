import { type DayEntry } from "./day-entry";

const ENTRY_TTL_MS = 60_000;

const registry: { entry: DayEntry | null; listeners: Set<() => void>; nextId: number } = {
  entry: null,
  listeners: new Set(),
  nextId: 1,
};

function notify() {
  registry.listeners.forEach((listener) => listener());
}

function patch(id: number, fields: Partial<DayEntry>) {
  if (registry.entry?.id !== id) {
    return;
  }

  registry.entry = { ...registry.entry, ...fields };
  notify();
}

export function endDayEntry(id?: number): void {
  if (!registry.entry || (id !== undefined && registry.entry.id !== id)) {
    return;
  }

  registry.entry = null;
  notify();
}

/** An intro waiting for Start waits on no reply, so it never outlives the day it showed. */
function expireAtDayEnd(id: number, dayEndsAt: number) {
  const wait = dayEndsAt - Date.now();

  if (wait <= 0) {
    patch(id, { expired: true });
    return;
  }

  setTimeout(() => patch(id, { expired: true }), wait);
}

export function beginDayEntry(
  input: Omit<DayEntry, "applied" | "expired" | "id" | "result" | "shown">,
): DayEntry {
  const entry: DayEntry = {
    ...input,
    applied: false,
    expired: false,
    id: registry.nextId,
    result: null,
    shown: false,
  };

  registry.nextId += 1;
  registry.entry = entry;
  notify();

  if (entry.waiting) {
    expireAtDayEnd(entry.id, input.day.shown.day.dayEndsAt);
  }

  return entry;
}

/**
 * A tap holds until its reply comes, however slow, and after its day has ended too: the server decides
 * what a tap on a day that's over opens. A reply nothing applied lets go a minute after it came.
 */
export function updateDayEntry(id: number, fields: Partial<Pick<DayEntry, "href" | "result">>) {
  patch(id, fields);

  if (fields.result) {
    setTimeout(() => {
      if (registry.entry?.applied === false) {
        patch(id, { expired: true });
      }
    }, ENTRY_TTL_MS);
  }
}

export function markDayEntryApplied(id: number): void {
  patch(id, { applied: true });
}

export function markDayEntryShown(id: number): void {
  if (!registry.entry?.shown) {
    patch(id, { shown: true });
  }
}

export function moveDayEntry(id: number, { blockId, href }: { blockId?: string; href: string }) {
  const entry = registry.entry?.id === id ? registry.entry : null;

  if (!entry) {
    return;
  }

  const block = entry.day.shown.day.blocks.find(
    (candidate) => "id" in candidate && candidate.id === blockId,
  );

  patch(id, {
    href,
    step:
      block && blockId
        ? { blockId, position: block.position, ref: null, screen: "session" }
        : entry.step,
  });
}

export function failDayEntry(id: number): void {
  patch(id, { applied: false, result: { kind: "failed" } });
}

export function getDayEntry(): DayEntry | null {
  return registry.entry;
}

export function subscribeToDayEntry(listener: () => void): () => void {
  registry.listeners.add(listener);
  return () => registry.listeners.delete(listener);
}
