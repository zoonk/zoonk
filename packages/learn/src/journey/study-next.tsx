"use client";

import { LANGUAGE_AIMS } from "@zoonk/core/language/aims/language-aims";
import { type NextLevelOffer } from "@zoonk/core/sets/set-contract";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { Eyebrow } from "../_components/eyebrow";
import { DoneMark } from "../_components/status-mark";
import {
  Suggestion,
  SuggestionAction,
  SuggestionActions,
  SuggestionDescription,
  SuggestionHeader,
  SuggestionLine,
  SuggestionOpen,
  SuggestionSaveError,
  SuggestionSummary,
} from "../_components/suggestion";
import { useSharedRequest, useSharedState } from "../plan/layout-shared";
import { usePlanScreen } from "../plan/plan-context";
import { type PlanSuggestionHost, SlotContent } from "../plan/plan-suggestion-context";
import {
  type NextLevel,
  useNextLevelChip,
  useNextLevelTitle,
} from "../session/story/story-next-level";
import { CertificateAction, useCertificateClaimFailed } from "./course-certificate";
import { RelatedCourses } from "./related-courses";

const START_FAILED = "startFailed";

/** The same press as Today's and the story's: a course's next level is a new goal, a language's a higher aim. */
function KeepGoingAction({
  offer,
  startNextLevel,
}: {
  offer: NextLevel;
  startNextLevel: () => Promise<boolean>;
}) {
  const t = useExtracted();
  const { actions } = usePlanScreen();
  const [, setFailed] = useSharedState(START_FAILED, false);
  const [isPending, startTransition] = useTransition();
  const request = useSharedRequest("start", isPending);

  const raiseAim = async (to: string) => {
    const aim = LANGUAGE_AIMS.find((level) => level === to);
    const reply = aim ? await actions.change([{ aim, kind: "setAim" }]) : null;

    return reply !== null && reply.status !== "refused";
  };

  const start = () => {
    startTransition(async () => {
      request.start();

      const { data: started } = await safeAsync(() =>
        untilNavigation(offer.kind === "aim" ? raiseAim(offer.to) : startNextLevel()),
      );

      if (started === LEFT) {
        return;
      }

      setFailed(!started);
    });
  };

  return (
    <SuggestionAction busy={request.busy} onClick={start}>
      {t("Keep going")}
    </SuggestionAction>
  );
}

function useOfferTitle(offer: NextLevelOffer | null): string {
  const t = useExtracted();
  const levelTitle = useNextLevelTitle();

  if (!offer) {
    return t("You finished your plan");
  }

  return offer.kind === "related" ? t("Related courses") : levelTitle(offer);
}

function NextLevelChip() {
  return <Eyebrow>{useNextLevelChip()}</Eyebrow>;
}

/** The offer in the line: the next level under its chip, else what the finished plan leads to. */
function OfferSummary({ offer, title }: { offer: NextLevelOffer | null; title: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
      {offer && offer.kind !== "related" && <NextLevelChip />}
      <SuggestionSummary>{title}</SuggestionSummary>
    </div>
  );
}

/** A finished goal's way on, the offer Today leads with, beside the certificate it earned. */
export function StudyNextSuggestion({
  certificates,
  courseHref,
  startNextLevel,
}: PlanSuggestionHost) {
  const t = useExtracted();
  const { next: offer } = usePlanScreen().plan;
  const title = useOfferTitle(offer);
  const claimFailed = useCertificateClaimFailed();
  const [startFailed] = useSharedState(START_FAILED, false);
  const level = offer && offer.kind !== "related" ? offer : null;
  const related = offer?.kind === "related" ? offer.courses : [];

  return (
    <Suggestion label={title} mark={claimFailed ? <CircleAlertIcon /> : <DoneMark />}>
      <SuggestionLine>
        {claimFailed ? (
          <SuggestionSaveError className="min-w-0 flex-1" />
        ) : (
          <OfferSummary offer={offer} title={title} />
        )}
        <SuggestionActions>
          {offer && <SuggestionOpen />}
          {!offer && certificates && (
            <CertificateAction certificates={certificates} primary={false} />
          )}
        </SuggestionActions>
      </SuggestionLine>

      <SlotContent>
        {level && <NextLevelChip />}
        <SuggestionHeader>{title}</SuggestionHeader>
        {level && (
          <SuggestionDescription>
            {t({
              description:
                "Under the offer of a plan's next level: it goes on from the plan just finished.",
              message: "Starts where you finished.",
            })}
          </SuggestionDescription>
        )}

        <RelatedCourses courseHref={courseHref} related={related} />

        {startFailed && <SuggestionSaveError />}
        {(level || certificates) && (
          <SuggestionActions
            main={
              level ? (
                <KeepGoingAction offer={level} startNextLevel={startNextLevel} />
              ) : (
                certificates && <CertificateAction certificates={certificates} primary />
              )
            }
          >
            {level && certificates && (
              <CertificateAction certificates={certificates} primary={false} />
            )}
          </SuggestionActions>
        )}
        {claimFailed && <SuggestionSaveError />}
      </SlotContent>
    </Suggestion>
  );
}
