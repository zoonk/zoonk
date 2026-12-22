"use client";

import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { Link } from "@zoonk/learner-web/i18n/navigation";

/** Named by the site it shows, so screen readers and voice control call it what the page calls it. */
export function LearnerHomeLink() {
  const { homeHref, logo: Logo, name } = useLearnerSite();

  return (
    <Link
      aria-label={name}
      className="focus-visible:ring-ring/50 -m-2.5 flex items-center rounded-xl p-2.5 outline-none focus-visible:ring-[3px]"
      href={homeHref}
    >
      <Logo className="size-6" />
    </Link>
  );
}
