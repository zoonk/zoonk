/** Only a checkpoint's duel ends on its showdown, so every other task's story leaves it out of its first load. */
export function loadDuelShowdown() {
  return import("./duel-showdown").then(({ DuelShowdown }) => ({ default: DuelShowdown }));
}
