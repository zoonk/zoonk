const OPEN_COMMAND_PALETTE_EVENT = "zoonk:open-command-palette";

/** The palette streams in after the page, so an early "Search" waits for it; a later palette never opens on its own. */
const PENDING_OPEN_MS = 10_000;

let pendingOpenAt: number | null = null;
let pendingQuery = "";

function hasPendingRequest() {
  return pendingOpenAt !== null && Date.now() - pendingOpenAt < PENDING_OPEN_MS;
}

export function openCommandPalette() {
  searchInCommandPalette("");
}

/** Opens the palette with `query` already in its field, so its results are the first thing shown. */
export function searchInCommandPalette(query: string) {
  const unanswered = globalThis.dispatchEvent(
    new CustomEvent(OPEN_COMMAND_PALETTE_EVENT, { cancelable: true, detail: query }),
  );

  pendingOpenAt = unanswered ? Date.now() : null;
  pendingQuery = unanswered ? query : "";
}

export function dropPendingCommandPalette() {
  pendingOpenAt = null;
  pendingQuery = "";
}

function getQuery(event: Event): string {
  return event instanceof CustomEvent && typeof event.detail === "string" ? event.detail : "";
}

export function listenForCommandPaletteOpen(open: (query: string) => void): () => void {
  function answer(event: Event) {
    event.preventDefault();
    open(getQuery(event));
  }

  globalThis.addEventListener(OPEN_COMMAND_PALETTE_EVENT, answer);

  if (hasPendingRequest()) {
    open(pendingQuery);
  }

  dropPendingCommandPalette();

  return () => globalThis.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, answer);
}

/** It never answers, so the request waits for the palette it loads. */
export function listenForCommandPaletteRequest(request: () => void): () => void {
  globalThis.addEventListener(OPEN_COMMAND_PALETTE_EVENT, request);

  if (hasPendingRequest()) {
    request();
  }

  return () => globalThis.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, request);
}
