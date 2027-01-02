"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { afterFirstInput, hadFirstInput } from "@zoonk/utils/after-first-input";
import { maskPrivateText } from "@zoonk/utils/mask-private-text";
import { useEffect, useSyncExternalStore } from "react";
import { useUsageDataSharing } from "./use-usage-data-sharing";

let isCounting = false;

/** Vercel's script stays after `<Analytics>` unmounts and still sends `track()` events, so it asks each time. */
function maskWhileCounting(event: BeforeSendEvent): BeforeSendEvent | null {
  return isCounting ? { ...event, url: maskPrivateText(event.url) } : null;
}

function subscribeToFirstInput(listener: () => void) {
  let listening = true;

  void afterFirstInput().then(() => {
    if (listening) {
      listener();
    }
  });

  return () => {
    listening = false;
  };
}

function useFirstInput(): boolean {
  return useSyncExternalStore(subscribeToFirstInput, hadFirstInput, () => false);
}

/**
 * Vercel's count of visits, only while `share`. It counts a visitor when its script loads, so that waits for a
 * person's first input: a bot that loads a page and leaves is never one.
 */
export function VisitCount({ share }: { share: boolean }) {
  const touched = useFirstInput();

  useEffect(() => {
    isCounting = share;

    return () => {
      isCounting = false;
    };
  }, [share]);

  return share && touched ? <Analytics beforeSend={maskWhileCounting} debug={false} /> : null;
}

function CountedByChoice() {
  return <VisitCount share={useUsageDataSharing() === true} />;
}

/**
 * The same for a site with no account and no question of its own. Where the law wants a yes first, it counts only
 * whoever said it on zoonk.com. The app serves `country-route` at `/api/country`, asked once a person is there.
 */
export function PublicVisitCount() {
  return useFirstInput() ? <CountedByChoice /> : null;
}
