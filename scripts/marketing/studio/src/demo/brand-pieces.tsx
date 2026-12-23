/* oxlint-disable no-magic-numbers -- Coordinates of drawings and hours of a day. */
"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";

/** Something to move on a company's page, drawn at rest for its picture. */
function PlayCard({
  children,
  share,
  title,
}: {
  children: ReactNode;
  /** Where the slider's knob stands, from 0 to 1. */
  share: number;
  title: string;
}) {
  const at = `${share * 100}%`;

  return (
    <section className="ring-border bg-card mt-10 flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset">
      <h2 className="text-lg font-semibold tracking-[-0.015em]">{title}</h2>
      {children}
      <span className="bg-muted relative mb-2 h-2 rounded-full">
        <span
          className="bg-foreground absolute inset-y-0 left-0 rounded-full"
          style={{ width: at }}
        />
        <span
          className="ring-foreground/15 absolute top-1/2 size-7 -translate-1/2 rounded-full bg-white shadow-md ring-1"
          style={{ left: at }}
        />
      </span>
    </section>
  );
}

const DAY_HOURS = 24;
const share = (hours: number) => `${(hours / DAY_HOURS) * 100}%`;

/** Both days on one clock, the first city's, so what lines up is what works for both. */
export function TwoCities() {
  const t = useExtracted("brandDemo");

  const days = [
    { city: t("You, in Berlin"), from: 9, hours: "12:00 – 17:00", to: 17 },
    { city: t("Your guest, in São Paulo"), from: 12, hours: "8:00 – 13:00", to: 24 },
  ];

  return (
    <PlayCard share={1 / 3} title={t("Find hours that work in both cities")}>
      <div className="flex flex-col gap-4">
        {days.map(({ city, from, hours, to }) => (
          <div className="flex flex-col gap-1.5" key={city}>
            <span className="flex justify-between gap-2 text-sm font-medium">
              {city}
              <span className="whitespace-nowrap tabular-nums">{hours}</span>
            </span>
            <span className="bg-muted relative h-9 overflow-hidden rounded-md">
              <span
                className="bg-foreground/25 absolute inset-y-0 rounded-md"
                style={{ left: share(from), width: share(to - from) }}
              />
              <span
                className="bg-success absolute inset-y-0"
                style={{ left: share(12), width: share(5) }}
              />
            </span>
          </div>
        ))}
      </div>
    </PlayCard>
  );
}

export function CoffeeCup() {
  const t = useExtracted("brandDemo");

  return (
    <PlayCard share={1 / 2} title={t("How strong do you like it?")}>
      <svg aria-hidden="true" className="mx-auto h-40" viewBox="0 0 220 170">
        <path d="M168 58h14a24 24 0 0 1 0 60h-20" fill="none" stroke="#c9ced6" strokeWidth="11" />
        <path d="M44 34h128l-9 104a18 18 0 0 1-18 16H71a18 18 0 0 1-18-16Z" fill="#eef0f3" />
        <path d="M49 56h118l-7 80a14 14 0 0 1-14 12H70a14 14 0 0 1-14-12Z" fill="#844b22" />
      </svg>
      <div className="flex items-baseline justify-between gap-2 text-sm font-medium">
        <span>{t({ description: "How strong a coffee is.", message: "Balanced" })}</span>
        <span className="tabular-nums">{t("20 g coffee, 320 g water")}</span>
      </div>
    </PlayCard>
  );
}

const REACH = 175;
const ROBOT = 250;
const BOXES = [120, 440];

export function RobotReach() {
  const t = useExtracted("brandDemo");

  return (
    <PlayCard share={0.41} title={t("Move the robot until it reaches both boxes")}>
      <svg aria-hidden="true" className="w-full" viewBox="0 0 560 210">
        <path
          className="fill-success/10 stroke-success/40"
          d={`M${ROBOT - REACH} 182A${REACH} ${REACH} 0 0 1 ${ROBOT + REACH} 182Z`}
          strokeDasharray="5 6"
          strokeWidth="2"
        />
        <path className="stroke-border" d="M20 182H540" strokeWidth="3" />
        {BOXES.map((x) => (
          <rect
            className={cn(Math.abs(x - ROBOT) < REACH ? "fill-success" : "fill-foreground/25")}
            height="44"
            key={x}
            rx="7"
            width="52"
            x={x - 26}
            y="98"
          />
        ))}
        <path
          className="stroke-foreground"
          d={`M${ROBOT} 182v-46L${ROBOT + 44} 84L${ROBOT + 100} 100`}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="15"
        />
        <circle className="fill-background" cx={ROBOT} cy="136" r="4" />
        <circle className="fill-background" cx={ROBOT + 44} cy="84" r="4" />
        <rect className="fill-foreground" height="16" rx="5" width="60" x={ROBOT - 30} y="168" />
      </svg>
    </PlayCard>
  );
}
