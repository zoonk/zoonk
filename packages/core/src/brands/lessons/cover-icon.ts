import { COVER_ICON_LINES } from "./cover-icon-lines";
import { COVER_ICONS } from "./cover-icons";

/** What draws the icon of this name. Null for any other text, such as `OWN_PICTURE`. */
export function getIconLine(name: string | null): string | null {
  const icon = COVER_ICONS.find((one) => one === name);
  return icon ? COVER_ICON_LINES[icon] : null;
}
