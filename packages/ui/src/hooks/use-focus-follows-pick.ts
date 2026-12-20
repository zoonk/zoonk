import { useLayoutEffect, useRef } from "react";

/**
 * A radio group's focus goes with its pick, as an arrow key moves both: a number key that picks
 * another option takes the focus ring there, so the ring never marks an option the learner left.
 * Spread the ref on the group.
 */
export function useFocusFollowsPick<Group extends HTMLElement>() {
  const ref = useRef<Group>(null);
  const picked = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const group = ref.current;

    const checked =
      group?.querySelector<HTMLElement>("[role='radio'][aria-checked='true']") ?? null;

    const focused = document.activeElement;

    if (
      checked &&
      checked !== picked.current &&
      checked !== focused &&
      focused?.matches("[role='radio']") &&
      group?.contains(focused)
    ) {
      checked.focus();
    }

    picked.current = checked;
  });

  return ref;
}
