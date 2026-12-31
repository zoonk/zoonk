"use client";

import { getPlanPath } from "@/lib/library-paths";
import { planItemAction } from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useTodayInZone } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { Door, Doors } from "../look/doors";
import { useTimeName } from "../plan/pick-time";
import { PlanSheet } from "../plan/plan-sheet";
import { usePlanReasons } from "../plan/use-plan-reasons";

/** A class that can have a topic, with the plan it has already or its next empty time. */
export type ClassToUse = {
  className: string;
  classSubjectId: string;
  /** Null for the whole class. */
  gradeKey: string | null;
  plannedDay: string | null;
  plannedId: string | null;
  time: { day: string; starts: string | null } | null;
};

/**
 * Puts a topic on a class's calendar and opens its plan. With several classes it asks which, and one that has it already
 * opens its plan.
 */
export function UseIt({
  asked,
  classes,
  isNew,
  itemId,
  timeZone,
}: {
  /** The time they came from. */
  asked: { day?: string; slot?: number };
  classes: readonly [ClassToUse, ...ClassToUse[]];
  /** Nobody wrote it yet, so this has it made. */
  isNew: boolean;
  itemId: string;
  /** The school's. */
  timeZone: string | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const nameTime = useTimeName(useTodayInZone(timeZone));
  const { change, pending } = useChange(usePlanReasons());
  const [isAsking, setIsAsking] = useState(false);
  const [first, ...others] = classes;

  const plan = ({ classSubjectId, gradeKey }: ClassToUse) =>
    change(() => planItemAction({ ...asked, classSubjectId, gradeKey, itemId }), {
      onDone: ({ sessionId }) => router.push(getPlanPath(sessionId)),
    });

  if (first.plannedId && others.length === 0) {
    return (
      // oxlint-disable-next-line zoonk/main-action-in-bar -- On the topic's cover.
      <EnterLink href={getPlanPath(first.plannedId)} size="lg">
        {t({
          description: "[button] Opens the plan a class already has. {name} is the class.",
          message: "See {name}’s plan",
          values: { name: first.className },
        })}
      </EnterLink>
    );
  }

  const useWords =
    others.length > 0
      ? t({
          description: "[button] Asks which class a topic goes to.",
          message: "Use it with a class",
        })
      : t({
          description: "[button] Puts a topic on a class's calendar. {name} is the class.",
          message: "Use it with {name}",
          values: { name: first.className },
        });

  return (
    <>
      {/* oxlint-disable-next-line zoonk/main-action-in-bar -- On the topic's cover. */}
      <EnterButton
        busy={pending}
        onClick={() => (others.length > 0 ? setIsAsking(true) : plan(first))}
        size="lg"
      >
        {isNew
          ? t({
              description: "[button] Has a topic's plan and lessons written.",
              message: "Make it for me",
            })
          : useWords}
      </EnterButton>
      {isAsking && (
        <PlanSheet onClose={() => setIsAsking(false)} title={t("Which class?")}>
          <Doors>
            {classes.map((one) => (
              <Door
                art={<ClassCircle isNamed name={one.className} size="100cqw" />}
                key={`${one.classSubjectId}:${one.gradeKey}`}
                open={
                  one.plannedId
                    ? { href: getPlanPath(one.plannedId) }
                    : {
                        onClick: () => {
                          setIsAsking(false);
                          plan(one);
                        },
                      }
                }
                title={one.className}
              >
                {one.plannedDay
                  ? t({
                      description: "A class already has this topic planned. {when} is its day.",
                      message: "Has it, {when}",
                      values: { when: nameTime({ day: one.plannedDay, starts: null }) },
                    })
                  : one.time && nameTime(one.time)}
              </Door>
            ))}
          </Doors>
        </PlanSheet>
      )}
    </>
  );
}
