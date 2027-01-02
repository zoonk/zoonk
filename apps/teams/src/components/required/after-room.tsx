"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { type recordTaught } from "@zoonk/core/teams/required/record-taught";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CheckIcon, PrinterIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";
import { Reminder } from "./reminder";
import { type WhatsLeft } from "./whats-left";
import { type Person } from "./who-was-there";

type Recorded = z.output<typeof recordTaught.output>;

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

/** Next time's lessons can't be an older class, so whoever began them isn't on it. */
function LeftOut({ people }: { people: readonly Person[] }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <PageSection>
      <PageSectionTitle className="text-lg">
        {t({
          description: "How many of the people somebody recorded in a class aren't on it.",
          message: "{count, plural, one {# person left out} other {# people left out}}",
          values: { count: people.length },
        })}
      </PageSectionTitle>
      <p className="text-sm">
        {t({
          description:
            "Why some people aren't on a class that was just recorded: it's from before they started taking the same training again. {names} is a list of them.",
          message: "Already taking it again: {names}",
          values: { names: format.list(people.map(({ name }) => name)) },
        })}
      </p>
    </PageSection>
  );
}

export function AfterRoom({
  back,
  began,
  company,
  left,
  people,
  title,
  today,
  trainingId,
}: {
  back: string;
  began: Recorded["began"];
  company: string;
  left: Recorded["left"];
  people: readonly Person[];
  title: string;
  today: Date;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const stillHave = useStillHave();
  const leftOut = people.filter(({ id }) => began.includes(id));

  return (
    <>
      <div className="flex flex-col gap-9" role="status">
        {leftOut.length < people.length && (
          <p className="flex items-center gap-2 text-sm font-medium">
            <CheckIcon aria-hidden="true" className="text-success size-4" />
            {t({
              description: "A training taught in a room was just recorded.",
              message: "Recorded",
            })}
          </p>
        )}
        {leftOut.length > 0 && <LeftOut people={leftOut} />}
        {[...Map.groupBy(left, ({ what }) => what)].map(([what, theirs]) => {
          const ids = new Set(theirs.map(({ personId }) => personId));
          const still = people.filter(({ id }) => ids.has(id));

          return (
            <PageSection key={what}>
              <PageSectionTitle className="text-lg">{stillHave(what, ids.size)}</PageSectionTitle>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <FaceStack people={still} size={40} />
                {what === "sheet" ? (
                  <LearnLink
                    className={buttonVariants({ variant: "outline" })}
                    href={getCompanyPath(company, `/sheets/${trainingId}`)}
                  >
                    <PrinterIcon aria-hidden="true" data-icon="inline-start" />
                    {t({
                      description: "A button. Opens certificates to print and sign by hand.",
                      message: "Print them",
                    })}
                  </LearnLink>
                ) : (
                  <Reminder
                    company={company}
                    count={still.length}
                    dueOn={null}
                    id={trainingId}
                    isMain={false}
                    people={still}
                    title={title}
                    today={today}
                  />
                )}
              </div>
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
