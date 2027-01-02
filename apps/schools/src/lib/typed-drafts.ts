type Listener = (draft: string) => void;

/**
 * What somebody typed in the search box on its way to another page. It stays in this page's memory: an address
 * with it would write a child's name down in every log it passes.
 */
function createTypedDraft() {
  const kept: { draft: string; listeners: Set<Listener> } = { draft: "", listeners: new Set() };

  return {
    drop: () => {
      kept.draft = "";
    },
    keep: (draft: string) => {
      kept.draft = draft;
      kept.listeners.forEach((listener) => listener(draft));
    },
    /** Answers at once with a draft that came while nobody listened. */
    listen: (listener: Listener) => {
      kept.listeners.add(listener);

      if (kept.draft) {
        listener(kept.draft);
      }

      return () => {
        kept.listeners.delete(listener);
      };
    },
    read: () => kept.draft,
  };
}

/** To our team, theirs to finish. */
export const helpDraft = createTypedDraft();
/** A question about the school, asked as soon as its page opens. */
export const questionDraft = createTypedDraft();
