"use client";

import { StepPage } from "@/components/setup/step-page";
import { type SignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { OtherWays } from "./enter-rows";

export type ClassNumber = SignInClass["numbers"][number];

/** The class as numbers, big enough for a small finger. A tablet several classes share shows each. */
export function NumberStep({
  classes,
  current,
  onAnotherClass,
  onClass,
  onNumber,
}: {
  classes: readonly SignInClass[];
  current: SignInClass;
  onAnotherClass: () => void;
  onClass: (code: string) => void;
  onNumber: (picked: ClassNumber) => void;
}) {
  const t = useExtracted();

  return (
    <StepPage
      art={classes.length > 1 ? undefined : <ClassCircle name={current.name} size={72} />}
      picture={null}
      school={current.school}
      title={t("What’s your number?")}
    >
      <div className="flex flex-col gap-5">
        {classes.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {classes.map(({ code, name }) => (
              <button
                aria-pressed={code === current.code}
                className="bg-muted/60 aria-pressed:bg-foreground aria-pressed:text-background focus-visible:ring-ring/50 min-h-11 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-[3px]"
                key={code}
                onClick={() => onClass(code)}
                type="button"
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-3">
          {current.numbers.map((picked) => (
            <li key={picked.number}>
              <button
                className="bg-muted/60 focus-visible:ring-ring/50 active:bg-muted flex aspect-square w-full items-center justify-center rounded-full text-2xl font-semibold tabular-nums outline-none select-none focus-visible:ring-[3px]"
                onClick={() => onNumber(picked)}
                type="button"
              >
                {picked.number}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <OtherWays onAnotherClass={onAnotherClass} showsEmail={current.hasEmails} />
    </StepPage>
  );
}
