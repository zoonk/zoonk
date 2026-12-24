"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { getCompanyPath } from "@/lib/company-paths";
import { type seeReturns } from "@zoonk/core/teams/lessons/returns";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { type z } from "zod";
import { createReturnsAdapters } from "./lesson-requests";
import { TeamsPlayer } from "./teams-player";

type ReturnsProps = z.output<typeof seeReturns.output> & { company: string };

/** For the player's own end slot, which takes a function. */
function renderReturnsEnd(company: string) {
  return <ReturnsEnd company={company} />;
}

function ReturnsEnd({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <>
      <TaskBody>
        <MomentHeader
          title={t({
            description: "Title after answering the questions somebody missed on an earlier day.",
            message: "That’s all of them",
          })}
        />
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          <EnterLink href={getCompanyPath(company)} link={TeamsLink}>
            <TaskActionLabel>
              {t({
                description: "[button] Leaves a finished lesson for the Today page.",
                message: "Done",
              })}
            </TaskActionLabel>
          </EnterLink>
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

/** Questions they missed on another day, from every course, one after the other. */
export function ReturnsPlayer({ company, language, learnerId, questions }: ReturnsProps) {
  const t = useExtracted();

  const title = t({
    description: "Title of a few questions somebody got wrong on an earlier day.",
    message: "To see again",
  });

  const lesson = useMemo(
    () => ({
      canDo: null,
      chapter: null,
      description: "",
      id: questions.map(({ step }) => step.id).join(":"),
      language,
      level: "overview" as const,
      skills: [],
      steps: questions.map(({ step }) => step),
      summary: null,
      targetLanguage: null,
      title,
    }),
    [language, questions, title],
  );

  const adapters = useMemo(
    () => createReturnsAdapters({ company, learnerId, questions }),
    [company, learnerId, questions],
  );

  const slots = useMemo(() => ({ completion: () => renderReturnsEnd(company) }), [company]);

  return (
    <TeamsPlayer
      adapters={adapters}
      exit={getCompanyPath(company)}
      lesson={lesson}
      slots={slots}
      viewer={{ learnerId: `${learnerId}:returns` }}
    />
  );
}
