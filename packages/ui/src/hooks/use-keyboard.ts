import {
  type KeyboardEvent as ReactKeyboardEvent,
  use,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { bindHeldEnter } from "../lib/held-microphone";
import {
  SHORTCUTS,
  type ShortcutName,
  isModShortcut,
  isTypedShortcut,
  shortcutKeys,
} from "../lib/shortcuts";
import { PopupShortcutLayer } from "./_utils/popup-shortcut-layer";
import {
  SCREEN_ENTER_ATTRIBUTE,
  getNumberKeyIndex,
  isInLayerOf,
  isScreenShortcut,
} from "./_utils/screen-shortcut";

/**
 * A held Enter acts once, as screen shortcuts do: put it on a control whose own Enter would act
 * again on each repeat, such as a button or a field that submits its form.
 */
export function ignoreHeldEnter(event: ReactKeyboardEvent) {
  if (event.key === "Enter" && event.repeat) {
    event.preventDefault();
  }
}

/**
 * Put on a radio or an answer's checkbox: Enter leaves it unpicked and runs the screen's main
 * action, as in a form, so only Space, a tap, an arrow or a number picks.
 */
export function leaveEnterToScreen(event: ReactKeyboardEvent) {
  if (event.key === "Enter") {
    event.preventDefault();
  }
}

/** Spread on a control whose Enter runs the screen's main action, as a checkbox's does in a form. */
export const SCREEN_ENTER = { [SCREEN_ENTER_ATTRIBUTE]: "" } as const;

const AUDIO_BUTTON = {
  ...SCREEN_ENTER,
  "aria-keyshortcuts": shortcutKeys("audio"),
  onKeyDown: ignoreHeldEnter,
} as const;

type KeyboardModifiers = {
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
};

type ModifierMode = "all" | "any" | "none";

/** `void` means handled, `false` means not handled (`preventDefault` is skipped). */
// oxlint-disable-next-line @typescript-eslint/no-invalid-void-type -- `void` is the correct return type here; `undefined` breaks contextual typing for callbacks like `() => toggle()`
type ShortcutResult = false | void;

function hasAnyModifier(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

function getModifierChecks(event: KeyboardEvent, modifiers: KeyboardModifiers): boolean[] {
  const checks: boolean[] = [];

  if (modifiers.altKey !== undefined) {
    checks.push(modifiers.altKey === event.altKey);
  }

  if (modifiers.ctrlKey !== undefined) {
    checks.push(modifiers.ctrlKey === event.ctrlKey);
  }

  if (modifiers.metaKey !== undefined) {
    checks.push(modifiers.metaKey === event.metaKey);
  }

  if (modifiers.shiftKey !== undefined) {
    checks.push(modifiers.shiftKey === event.shiftKey);
  }

  return checks;
}

function checkModifiers({
  event,
  mode,
  modifiers,
}: {
  event: KeyboardEvent;
  mode: ModifierMode;
  modifiers?: KeyboardModifiers;
}): boolean {
  if (mode === "none") {
    return !hasAnyModifier(event);
  }

  if (!modifiers || Object.keys(modifiers).length === 0) {
    return true;
  }

  const checks = getModifierChecks(event, modifiers);

  if (mode === "any") {
    return checks.some(Boolean);
  }

  return checks.every(Boolean);
}

function useKeyboardCallback(
  keys: readonly string[],
  callback: (event: KeyboardEvent) => ShortcutResult,
  options: {
    /** `all` (the default) needs every modifier, `any` one of them, `none` no modifier at all. */
    mode?: ModifierMode;
    /** With none given, only the key matters. */
    modifiers?: KeyboardModifiers;
    /** Leaves the key to the control in focus and acts once however long the key is held. */
    screen?: boolean;
  } = {},
) {
  const { mode = "all", modifiers, screen = false } = options;
  const inPopup = use(PopupShortcutLayer);
  const { altKey, ctrlKey, metaKey, shiftKey } = modifiers ?? {};

  const onKeyPress = useEffectEvent((event: KeyboardEvent) => {
    const handled = callback(event);

    if (handled !== false) {
      event.preventDefault();
    }
  });

  // Before paint, so a key pressed as soon as its screen shows already works.
  useLayoutEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!keys.includes(event.key)) {
        return;
      }

      if (screen && !isScreenShortcut(event, { inPopup })) {
        return;
      }

      const mods = { altKey, ctrlKey, metaKey, shiftKey };

      if (checkModifiers({ event, mode, modifiers: mods })) {
        onKeyPress(event);
      }
    }

    globalThis.addEventListener("keydown", handleKeyDown);
    return () => globalThis.removeEventListener("keydown", handleKeyDown);
  }, [keys, mode, screen, inPopup, altKey, ctrlKey, metaKey, shiftKey]);
}

const MOD_KEY = { mode: "any", modifiers: { ctrlKey: true, metaKey: true } } as const;
const SCREEN_KEY = { mode: "none", screen: true } as const;
const FIELD_KEY = { mode: "none" } as const;

const TYPED_KEY = {
  modifiers: { altKey: false, ctrlKey: false, metaKey: false },
  screen: true,
} as const;

function keyOptions(name: ShortcutName, fromField: boolean) {
  if (isModShortcut(name)) {
    return MOD_KEY;
  }

  if (isTypedShortcut(name)) {
    return TYPED_KEY;
  }

  return fromField ? FIELD_KEY : SCREEN_KEY;
}

/**
 * Answers one of `SHORTCUTS`. A screen's key leaves itself to a field or a control in focus and
 * acts once however long it's held; `fromField` answers from inside a field too, for a screen whose
 * only field always has focus. Return `false` when the action can't run, so the key keeps its
 * default.
 */
export function useShortcut(
  name: ShortcutName,
  callback: (event: KeyboardEvent) => ShortcutResult,
  { enabled = true, fromField = false }: { enabled?: boolean; fromField?: boolean } = {},
) {
  useKeyboardCallback(
    SHORTCUTS[name].keys,
    (event) => (enabled ? callback(event) : false),
    keyOptions(name, fromField),
  );
}

/** A held Enter presses a focused button once, as it acts once on the screen. */
export function useHeldEnterOnce() {
  useKeyboardCallback(SHORTCUTS.main.keys, (event) => {
    if (!event.repeat || !(event.target instanceof HTMLButtonElement)) {
      return false;
    }
  });
}

/** A control one screen size hides (`lg:hidden`) answers no key: a key presses only what is drawn. */
function isDrawn(element: HTMLElement | null): element is HTMLElement {
  return element !== null && element.getClientRects().length > 0;
}

/** Return `false` when the action can't run, so Enter keeps its default. */
export function useEnterKey(
  callback: (event: KeyboardEvent) => ShortcutResult,
  { enabled = true }: { enabled?: boolean } = {},
) {
  useShortcut("main", callback, { enabled });
}

/**
 * Enter presses the control it's given, when it's drawn. `focus` moves focus there first, so the
 * next Enter is the control's own.
 */
export function useEnterClick<Target extends HTMLElement>({
  enabled = true,
  focus = false,
}: { enabled?: boolean; focus?: boolean } = {}) {
  const ref = useRef<Target>(null);

  useEnterKey(
    (event) => {
      if (!isDrawn(ref.current) || !isInLayerOf(event, ref.current)) {
        return false;
      }

      if (focus) {
        ref.current.focus();
      }

      ref.current.click();
    },
    { enabled },
  );

  // Until React answers Enter here, the head script holds the key as a press (`HELD_PRESS_SCRIPT`).
  useLayoutEffect(() => {
    const control = ref.current;
    return control ? bindHeldEnter(control) : undefined;
  }, []);

  return ref;
}

/** P plays or pauses the screen's audio. Spread the result on its button: Enter there runs the screen's main action, and plays only when there's none. */
export function useAudioKey(toggle: () => ShortcutResult) {
  useShortcut("audio", toggle);
  return AUDIO_BUTTON;
}

/**
 * Esc presses the control it's given, so it does exactly what a click there does (a question
 * before leaving included) and nothing when the control isn't drawn.
 */
export function useEscapeClick<Target extends HTMLElement>({
  enabled = true,
  fromField = false,
}: { enabled?: boolean; fromField?: boolean } = {}) {
  const ref = useRef<Target>(null);

  useShortcut(
    "leave",
    () => {
      if (!isDrawn(ref.current)) {
        return false;
      }

      ref.current.click();
    },
    { enabled, fromField },
  );

  return ref;
}

/**
 * Esc undoes something the screen holds, such as a picked card, instead of leaving the screen: it
 * runs ahead of every other Esc on the page (`capture`) and keeps the key from them.
 */
export function useEscapeCancel(cancel: () => void, { enabled }: { enabled: boolean }) {
  const onCancel = useEffectEvent(cancel);
  const inPopup = use(PopupShortcutLayer);

  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (
        !(SHORTCUTS.leave.keys as readonly string[]).includes(event.key) ||
        hasAnyModifier(event) ||
        !isScreenShortcut(event, { inPopup })
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }

    globalThis.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => globalThis.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [enabled, inPopup]);
}

/** Return `false` from `onPick` for a key that picked nothing. */
export function useNumberKeys({
  count,
  enabled = true,
  onPick,
}: {
  count: number;
  enabled?: boolean;
  onPick: (index: number) => ShortcutResult;
}) {
  const pick = useEffectEvent(onPick);
  const inPopup = use(PopupShortcutLayer);

  // Before paint, like `useKeyboardCallback`: a question's keys work once it shows.
  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      const index = getNumberKeyIndex(event);

      if (index === null || index >= count || !isScreenShortcut(event, { inPopup })) {
        return;
      }

      if (pick(index) !== false) {
        event.preventDefault();
      }
    }

    globalThis.addEventListener("keydown", handleKeyDown);
    return () => globalThis.removeEventListener("keydown", handleKeyDown);
  }, [count, enabled, inPopup]);
}
