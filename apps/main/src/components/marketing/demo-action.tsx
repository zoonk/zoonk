import { Link } from "@/i18n/navigation";
import { type DemoScreen, getDemoHref } from "@/lib/public/demo-screens";
import { CAPTION_ACTION_CLASS } from "./marketing-stage";

/** The example's action at its caption's end: opens its demo, which nothing prefetches. */
export function TryDemo({ label, screen }: { label: string; screen: DemoScreen }) {
  return (
    <Link className={CAPTION_ACTION_CLASS} href={getDemoHref(screen)} prefetch={false}>
      {label}
    </Link>
  );
}
