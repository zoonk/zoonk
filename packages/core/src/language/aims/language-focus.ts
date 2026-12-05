/** What a language plan gives the most time to: speaking with people, or every skill alike. */
export const LANGUAGE_FOCUSES = ["conversation", "balanced"] as const;

export type LanguageFocus = (typeof LANGUAGE_FOCUSES)[number];

export function isLanguageFocus(value: unknown): value is LanguageFocus {
  return LANGUAGE_FOCUSES.some((focus) => focus === value);
}

/** A goal's focus; goals saved before it existed, and any value core didn't write, are balanced. */
export function readLanguageFocus(details: Record<string, unknown>): LanguageFocus {
  return details.languageFocus === "conversation" ? "conversation" : "balanced";
}
