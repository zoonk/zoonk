"use client";

import { type PageMissionLinks } from "@zoonk/learn/missions/page-mission-links";
import { useRouter } from "../i18n/navigation";
import { skipPageMissionAction } from "./skip-page-mission-action";

/** Each step opens one's own page with that one thing open. */
export function usePageMissionLinks(): PageMissionLinks {
  const router = useRouter();

  return {
    hrefOf: (step) => `/page?do=${step}`,
    skip: async () => {
      const skipped = await skipPageMissionAction();

      if (skipped) {
        router.refresh();
      }

      return skipped;
    },
  };
}
