"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { getCompanyPath } from "@/lib/company-paths";
import { type CreateLessonQuestionInput } from "@zoonk/core/lesson-questions/contract";
import { type LessonTutorConfig } from "@zoonk/player/lesson/lesson-player-types";
import { getPageTutorConnection } from "@zoonk/player/questions/example-tutor";
import { useExtracted } from "next-intl";
import { useMemo } from "react";

const MOST_EARLIER = 6;

type HelpAt = { company: string; givenId: string; lessonId: string; version: number };

function getStepId(context: CreateLessonQuestionInput["context"]): string | null {
  return context.kind === "step" || context.kind === "answer" ? context.stepId : null;
}

function connectHelp({ company, ...at }: HelpAt): LessonTutorConfig["connection"] {
  // A question keeps its name until something answers, so one whose answer never arrived isn't paid twice. Asking
  // again after that is another question.
  const unheard = new Map<string, string>();

  return getPageTutorConnection(async ({ context, question, requestId: asked }, earlier) => {
    const requestId = unheard.get(asked) ?? crypto.randomUUID();
    unheard.set(asked, requestId);

    const response = await fetch("/api/lesson/help", {
      body: JSON.stringify({
        company,
        input: {
          ...at,
          earlier: earlier.slice(-MOST_EARLIER),
          question,
          requestId,
          stepId: getStepId(context),
        },
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    unheard.delete(asked);

    return response.ok && response.body
      ? response.body.pipeThrough(new TextDecoderStream())
      : response;
  });
}

export function useLessonHelp({
  company,
  givenId,
  isOn,
  lessonId,
  version,
}: HelpAt & { isOn: boolean }): LessonTutorConfig | undefined {
  const t = useExtracted();
  const simpler = t("Explain it more simply");
  const deeper = t("Explain in more detail");
  const example = t("Give me another example");

  return useMemo(
    () =>
      isOn
        ? {
            buddy: null,
            canAsk: true,
            connection: connectHelp({ company, givenId, lessonId, version }),
            isHelp: true,
            navigation: { linkComponent: TeamsLink, loginHref: getCompanyPath(company) },
            suggestions: [
              { id: "simpler", label: simpler },
              { id: "deeper", label: deeper },
              { id: "example", label: example },
            ],
          }
        : undefined,
    [company, deeper, example, givenId, isOn, lessonId, simpler, version],
  );
}
