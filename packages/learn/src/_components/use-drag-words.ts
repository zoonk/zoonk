import { type ScreenReaderInstructions } from "@dnd-kit/core";
import { useExtracted } from "next-intl";

/** What a screen reader says about any row moved by keyboard, wherever it lands. */
export function useDragWords(): {
  cancelled: (item: string) => string;
  instructions: ScreenReaderInstructions;
} {
  const t = useExtracted();

  return {
    cancelled: (item) => t("Stopped moving {item}. It stays where it was.", { item }),
    instructions: {
      draggable: t(
        "To move an item, press Space or Enter, use the arrow keys to move it, then press Space or Enter again to drop it. Press Escape to cancel.",
      ),
    },
  };
}
