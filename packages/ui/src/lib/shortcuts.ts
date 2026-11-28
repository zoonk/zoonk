type Shortcut = {
  /** What the keycap shows; a `mod` shortcut gets ⌘ or Ctrl before it. */
  cap: string;
  /** What the key does, for the design site's Keyboard page. */
  does: string;
  /** `KeyboardEvent.key` values. */
  keys: readonly string[];
  /** Pressed with ⌘ on an Apple keyboard and Ctrl on the others. */
  mod?: true;
  /** A character most keyboards type with Shift, so Shift never counts against it. */
  typed?: true;
};

/** In the order of a keyboard's number row, so 0 picks the tenth option. */
const NUMBER_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"] as const;

/**
 * Every key the product answers beyond the control in focus. The handlers in
 * `@zoonk/ui/hooks/use-keyboard`, `ShortcutKbd` and `shortcutKeys` (for `aria-keyshortcuts`) all read
 * it, and `scripts/verify/shortcut-keys.test.mts` fails on a key bound or drawn anywhere else.
 */
export const SHORTCUTS = {
  audio: { cap: "P", does: "Play or pause the screen's audio", keys: ["p", "P"] },
  leave: {
    cap: "Esc",
    does: "Close what is open; with nothing open, do what ✕ or the way back on screen does",
    keys: ["Escape"],
  },
  main: { cap: "⏎", does: "Press the screen's main action", keys: ["Enter"] },
  next: { cap: "→", does: "Go to the next screen, question or map", keys: ["ArrowRight"] },
  pick: { cap: "1–9, 0", does: "Pick the option with that number", keys: NUMBER_KEYS },
  previous: { cap: "←", does: "Go to the previous screen, question or map", keys: ["ArrowLeft"] },
  save: { cap: "S", does: "Save this mind map", keys: ["s", "S"] },
  search: { cap: "K", does: "Search or ask, on every page", keys: ["k", "K"], mod: true },
  shortcuts: { cap: "?", does: "Show the keyboard shortcuts", keys: ["?"], typed: true },
  sidebar: { cap: "B", does: "Collapse or expand the sidebar on screen", keys: ["b"], mod: true },
  tap: { cap: "Space", does: "Tap the beat", keys: [" "] },
  unsure: { cap: "U", does: "Mark this answer as not sure in a mock exam", keys: ["u", "U"] },
} as const satisfies Record<string, Shortcut>;

export type ShortcutName = keyof typeof SHORTCUTS;

/**
 * Where each key works, in the order the keyboard shortcuts panel lists them. Every key is in one
 * group (`shortcuts.test.ts`), so the panel can't miss one.
 */
export const SHORTCUT_GROUPS = {
  anywhere: ["search", "sidebar", "main", "leave", "shortcuts"],
  study: ["next", "previous", "pick", "audio", "unsure", "save", "tap"],
} as const satisfies Record<string, readonly ShortcutName[]>;

export type ShortcutGroup = keyof typeof SHORTCUT_GROUPS;

export function isModShortcut(name: ShortcutName): boolean {
  return "mod" in SHORTCUTS[name];
}

export function isTypedShortcut(name: ShortcutName): boolean {
  return "typed" in SHORTCUTS[name];
}

function keyName(key: string): string {
  if (key === " ") {
    return "Space";
  }

  return key.length === 1 ? key.toUpperCase() : key;
}

/** How many options number keys reach. */
export const MAX_PICK_KEYS = NUMBER_KEYS.length;

/** The number key that picks the option at `index`, or null past the tenth. */
export function pickKey(index: number): string | null {
  return NUMBER_KEYS[index] ?? null;
}

/**
 * The value for `aria-keyshortcuts`. With `index`, the one number key that picks that option
 * (undefined past the tenth).
 */
export function shortcutKeys(name: ShortcutName, index?: number): string | undefined {
  if (index !== undefined) {
    return pickKey(index) ?? undefined;
  }

  const names = [...new Set(SHORTCUTS[name].keys.map((key) => keyName(key)))];

  if (isModShortcut(name)) {
    return names.flatMap((key) => [`Meta+${key}`, `Control+${key}`]).join(" ");
  }

  return names.join(" ");
}
