"use client";

import { useEffect } from "react";
import { useRouter } from "../i18n/navigation";
import { getSessionHref } from "../lib/session/use-study-navigation";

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
