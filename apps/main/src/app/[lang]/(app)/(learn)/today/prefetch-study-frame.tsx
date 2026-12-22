"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getSessionHref } from "@zoonk/learner-web/lib/session/use-study-navigation";
import { useEffect } from "react";

/** Give the next stop a head start while Today hydrates, before the other tabs fill the connection. */
export function PrefetchStudyFrame({
  goalId,
  lessonHref,
}: {
  goalId: string;
  lessonHref: string | null;
}) {
  const href = lessonHref ?? getSessionHref({ goalId, limit: null });
  const router = useRouter();

  useEffect(() => {
    let active = true;

    const prefetch = () => {
      if (active) {
        router.prefetch(href, { kind: lessonHref ? "full" : "auto", onInvalidate: prefetch });
      }
    };

    prefetch();

    return () => {
      active = false;
    };
  }, [href, lessonHref, router]);

  return null;
}
