"use client";

import { Faces } from "@/components/app/faces";
import { type recordTaught } from "@zoonk/core/teams/required/record-taught";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { Reminder } from "./reminder";
import { PrintSheets, type WhatsLeft } from "./whats-left";
import { type Person } from "./who-was-there";

const FACES = 4;

type Left = z.output<typeof recordTaught.output>["left"];

function useStillHave(): (what: WhatsLeft, count: number) => string {
  const t = useExtracted();

  return (what, count) => {
    const values = { count };

    const sign = t({
      description: "How many people who were taught in a room still have something to sign.",
      message:
        "{count, plural, one {# person still has to sign} other {# people still have to sign}}",
      values,
    });

    const words: Record<WhatsLeft, string> = {
      lessons: t({
        description:
          "How many people who were taught in a room still have the course's lessons to do on a screen.",
        message:
          "{count, plural, one {# person still has lessons to do} other {# people still have lessons to do}}",
        values,
      }),
      practice: t({
        description:
          "How many people who were taught in a room still have to practice a conversation.",
        message:
          "{count, plural, one {# person still has to practice} other {# people still have to practice}}",
        values,
      }),
      sheet: sign,
      signature: sign,
    };

    return words[what];
  };
}

/** A class was recorded, and what it left somebody to do, with the way to it. */
export function AfterRoom({
  back,
  company,
  left,
  people,
  title,
  today,
  trainingId,
}: {
  back: string;
  company: string;
  left: Left;
  /** Whoever was there. */
  people: readonly Person[];
  title: string;
  today: Date;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const stillHave = useStillHave();

  return (
    <>
      <div className="flex flex-col gap-9" role="status">
        <p className="flex items-center gap-2 text-sm font-medium">
          <CheckIcon aria-hidden="true" className="text-success size-4" />
          {t({
            description: "A training taught in a room was just recorded.",
            message: "Recorded",
          })}
        </p>
        {[...Map.groupBy(left, ({ what }) => what)].map(([what, theirs]) => {
          const ids = new Set(theirs.map(({ personId }) => personId));
          const still = people.filter(({ id }) => ids.has(id));

          return (
            <PageSection key={what}>
              <PageSectionTitle className="text-lg">{stillHave(what, ids.size)}</PageSectionTitle>
              {what === "sheet" ? (
                <div className="flex items-center justify-between gap-4">
                  <Faces more={still.length - FACES} people={still.slice(0, FACES)} />
                  <PrintSheets company={company} trainingId={trainingId} />
                </div>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <Faces more={still.length - FACES} people={still.slice(0, FACES)} />
                  <Reminder
                    company={company}
                    dueOn={null}
                    id={trainingId}
                    people={still}
                    title={title}
                    today={today}
                  />
                </div>
              )}
            </PageSection>
          );
        })}
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton onClick={() => router.push(back)}>
            {t({ description: "[button] Leaves a finished screen.", message: "Done" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
