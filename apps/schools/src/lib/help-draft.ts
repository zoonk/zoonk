/**
 * What somebody typed in the search box on its way to Help. It stays in this page's memory: an address with it
 * would write a child's name down in every log it passes.
 */
const kept: { draft: string; listeners: Set<(draft: string) => void> } = {
  draft: "",
  listeners: new Set(),
};

export function keepHelpDraft(draft: string): void {
  kept.draft = draft;
  kept.listeners.forEach((listener) => listener(draft));
}

export function readHelpDraft(): string {
  return kept.draft;
}

/** Answers at once with a draft that came while nobody listened. */
export function listenForHelpDraft(listener: (draft: string) => void): () => void {
  kept.listeners.add(listener);

  if (kept.draft) {
    listener(kept.draft);
  }

  return () => kept.listeners.delete(listener);
}

export function dropHelpDraft(): void {
  kept.draft = "";
}
