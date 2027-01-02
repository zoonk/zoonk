import { getString, isJsonObject } from "@zoonk/utils/json";

/** The drawing a screen is taught on, whichever kind it is. Null for one without. */
export function drawingOfScreen(screen: unknown): string | null {
  const content = isJsonObject(screen) ? screen.content : null;

  if (!isJsonObject(content)) {
    return null;
  }

  return getString(isJsonObject(content.fields) ? content.fields.drawn : content.drawn, "drawing");
}

/** The one drawing a lesson's screens teach on, or null when they have none. */
export function drawingOfScreens(screens: readonly unknown[]): string | null {
  return screens.flatMap((screen) => drawingOfScreen(screen) ?? [])[0] ?? null;
}
