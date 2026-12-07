export const LANGUAGE_FOCUSES = ["conversation", "balanced"] as const;

export type LanguageFocus = (typeof LANGUAGE_FOCUSES)[number];

export function isLanguageFocus(value: unknown): value is LanguageFocus {
  return LANGUAGE_FOCUSES.some((focus) => focus === value);
}
