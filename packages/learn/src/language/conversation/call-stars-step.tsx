"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useCelebration } from "@zoonk/ui/hooks/use-celebration";
import { cn } from "@zoonk/ui/lib/utils";
import { RotateCcwIcon, StarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Stage, StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { BrainPowerCount } from "../../_components/stage-readouts";
import { ChallengeCallGate } from "./challenge-call-gate";
import { useConversationTitle } from "./conversation-labels";

type Result = NonNullable<LanguageConversationView["result"]>;

/**
 * A call earns a star for finishing, one for getting every goal across and one without Help, so
 * the count and the goals say which ones it has.
 */
function useEarnedStars({
  conversation,
  result,
}: {
  conversation: LanguageConversationView;
  result: Result;
}) {
  const t = useExtracted();
  const total = conversation.objectives.length;
  const met = conversation.objectives.filter((objective) => objective.met).length;
  const allMet = total > 0 && met >= total;

  return [
    { earned: result.stars > 0, label: t("Finished") },
    {
      earned: allMet,
      label: t("{met} of {total} goals", { met: String(met), total: String(total) }),
    },
    {
      earned: result.stars - 1 - (allMet ? 1 : 0) > 0,
      label: t({
        description: "Under the star a call earns when the learner didn't use Help.",
        message: "No help",
      }),
    },
  ];
}

function Stars({
  conversation,
  result,
}: {
  conversation: LanguageConversationView;
  result: Result;
}) {
  const t = useExtracted();
  const celebrate = useCelebration();
  const stars = useEarnedStars({ conversation, result });

  return (
    <ul
      aria-label={t("{stars, plural, =0 {# of 3 stars} one {# of 3 stars} other {# of 3 stars}}", {
        stars: result.stars,
      })}
      className="grid w-full max-w-sm grid-cols-3 items-start gap-2 sm:gap-6"
      data-slot="call-stars"
    >
      {stars.map((star) => (
        <li
          className="flex min-w-0 flex-col items-center gap-3 text-center wrap-anywhere"
          key={star.label}
        >
          <StarIcon
            aria-hidden="true"
            className={cn(
              "size-14 max-w-full stroke-[1.5]",
              star.earned
                ? cn("fill-success text-success", celebrate && "animate-settle")
                : "fill-muted text-muted-foreground/30",
            )}
          />
          <span className="text-muted-foreground text-sm leading-tight">
            {star.label}
            <span className="sr-only">
              {star.earned
                ? ` ${t({ description: "[star-status] Indicates that the learner has earned the conversation star.", id: "conversationStarEarned", message: "Earned" })}`
                : ` ${t("Not earned")}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Only a phase's boss call has a pass mark; every other call is a lesson, with no verdict. */
function isBossCall(conversation: LanguageConversationView) {
  return conversation.challenge === "boss" || conversation.challenge === "finalBoss";
}

function BossVerdict({
  conversation,
  result,
}: {
  conversation: LanguageConversationView;
  result: Result;
}) {
  const t = useExtracted();

  return (
    <>
      <div className="row-start-4 flex flex-col items-center gap-2">
        <StageTitle>
          {result.passed
            ? t({
                description: "The learner passed this challenge, not just finished it.",
                message: "Challenge passed",
              })
            : t("Not this time")}
        </StageTitle>
        <p className="text-muted-foreground">{conversation.title}</p>
      </div>

      {!result.passed &&
        (conversation.locked ? (
          <div className="row-start-5 mt-6 w-full">
            <ChallengeCallGate className="items-center text-center" form="inPlace" />
          </div>
        ) : (
          <StageLabel className="text-foreground">
            <RotateCcwIcon aria-hidden="true" className="text-muted-foreground" />
            {t("Rematch next time you study")}
          </StageLabel>
        ))}
    </>
  );
}

function CallTitle({ conversation }: { conversation: LanguageConversationView }) {
  const kind = useConversationTitle(conversation);

  return (
    <div className="row-start-4 flex flex-col items-center gap-2">
      <StageTitle>{conversation.title}</StageTitle>
      <p className="text-muted-foreground">{kind}</p>
    </div>
  );
}

export function StarsStep({
  conversation,
  result,
}: {
  conversation: LanguageConversationView;
  result: Result;
}) {
  return (
    <Stage className="pb-6">
      <StageObject className="h-auto lg:h-auto">
        <Stars conversation={conversation} result={result} />
      </StageObject>
      {isBossCall(conversation) ? (
        <BossVerdict conversation={conversation} result={result} />
      ) : (
        <CallTitle conversation={conversation} />
      )}
    </Stage>
  );
}

export function EarnedStep({ brainPower }: { brainPower: number }) {
  const t = useExtracted();

  return (
    <Stage>
      <StageObject>
        <span className="text-readout text-7xl lg:text-8xl">
          <BrainPowerCount points={brainPower} />
        </span>
      </StageObject>
      <StageTitle>{t("Brain Power")}</StageTitle>
    </Stage>
  );
}
