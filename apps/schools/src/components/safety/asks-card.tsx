"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { CardFrame } from "../today/card-frame";
import { countAsksAction } from "./talk-actions";

const LOOK_AGAIN_MS = 60_000;

/**
 * First on Today for whoever the school named, while a student waits for them. It says nothing of who, since
 * this screen may be open in front of a class.
 */
export function AsksCard({ first, schoolId }: { first: number; schoolId: string }) {
  const t = useExtracted();
  const [waiting, setWaiting] = useState(first);

  const look = useEffectEvent(async () => {
    if (document.visibilityState === "visible") {
      const { data } = await safeAsync(() => countAsksAction(schoolId));
      setWaiting((earlier) => data ?? earlier);
    }
  });

  useEffect(() => {
    const timer = globalThis.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => globalThis.clearInterval(timer);
  }, []);

  return (
    waiting > 0 && (
      <CardFrame slot="asks-card">
        <h2 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
          {t({
            description: "To an adult at school whom students asked for.",
            message: "{count, plural, one {A student needs you} other {# students need you}}",
            values: { count: waiting },
          })}
        </h2>
        <EnterLink
          className="shrink-0"
          href={`/asks?school=${schoolId}`}
          prefetch={false}
          size="lg"
        >
          {t({ description: "[button] Opens who asked for this person.", message: "See who" })}
        </EnterLink>
      </CardFrame>
    )
  );
}
