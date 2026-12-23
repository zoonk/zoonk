"use client";

import { useExtracted } from "next-intl";
import { useOffersSubscription } from "../learn-context";

/** A gate's title says what needs a subscription, so a host that sells none says only that it isn't there. */
export function useGateTitle(): (title: string) => string {
  const t = useExtracted();
  const offered = useOffersSubscription();

  return (title) =>
    offered
      ? title
      : t({
          description:
            "The title of a notice in the place of something this site doesn't offer, such as a long call with a character.",
          message: "This isn’t available here",
        });
}
