"use client";

import { useExtracted } from "next-intl";

/** An estimate gets a "~", read aloud as "about", and never says the day is here. */
export function DaysLeft({ days, estimated = false }: { days: number; estimated?: boolean }) {
  const t = useExtracted("daysLeft");

  if (!estimated) {
    return t("{days, plural, =0 {The day is here} one {# day left} other {# days left}}", { days });
  }

  if (days <= 0) {
    return t("Day not set yet");
  }

  return (
    <>
      <span aria-hidden="true">
        {t("{days, plural, one {~# day left} other {~# days left}}", { days })}
      </span>
      <span className="sr-only">
        {t("{days, plural, one {About # day left} other {About # days left}}", { days })}
      </span>
    </>
  );
}
