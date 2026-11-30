import { createHash } from "node:crypto";
import { slug } from "./measure.mts";
import { type NavigationMode } from "./navigation-checks.mts";
import { type ViewportName } from "./viewports.mts";

const SLUG_PREFIX_LENGTH = 90;
const HASH_LENGTH = 12;

function routeName(path: string): string {
  const name = slug(path);

  if (name.length <= SLUG_PREFIX_LENGTH) {
    return name;
  }

  const hash = createHash("sha256").update(path).digest("hex").slice(0, HASH_LENGTH);
  return `${name.slice(0, SLUG_PREFIX_LENGTH).replace(/-+$/u, "")}-${hash}`;
}

export function navigationFramesFolder({
  from,
  mode,
  to,
  viewport,
}: {
  from: string;
  mode: NavigationMode;
  to: string;
  viewport: ViewportName;
}): string {
  return `${viewport}-${mode}-${routeName(from)}-to-${routeName(to)}-frames`;
}
