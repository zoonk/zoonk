"use client";

import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { getPastedTitle } from "@zoonk/learn/onboarding/entry/pasted-material";
import {
  type CreateGoalsOutcome,
  type GoalLimit,
  needsAccountFor,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { GUEST_ATTACH_ACTIONS } from "@zoonk/learner-web/lib/goals/guest-attach-actions";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { createOnboardingGoalsAction } from "@zoonk/learner-web/onboarding/onboarding-actions";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { type ReactNode, useState } from "react";
import { TOOL_BAR_CLASS_NAMES, ToolBar } from "./tool-bar";
import { ToolNoteSlot } from "./tool-note-slot";
import { ToolAttachmentsSlot } from "./use-tool-attachments";

type Refusal = Exclude<CreateGoalsOutcome, { status: "created" }>;

const LINK_CLASS = "text-foreground font-medium soft-link";

const limitNotice = createOnDemand(() => import("./tool-limit-notice"));

function LimitLine({ limit }: { limit: GoalLimit }) {
  const t = useExtracted("askBox");
  const signUp = useSignUpHref();
  const needsAccount = needsAccountFor(limit.reason);
  const ToolLimitNotice = limitNotice.useModule({ enabled: !needsAccount })?.ToolLimitNotice;

  if (needsAccount) {
    return (
      <p className="text-muted-foreground text-sm" role="alert">
        <a className={LINK_CLASS} href={signUp}>
          {t("Create a free account")}
        </a>{" "}
        {t({
          description:
            "After the link “Create a free account”, when a visitor without one asks for more explanations.",
          message: "to ask more.",
        })}
      </p>
    );
  }

  return ToolLimitNotice ? (
    <ToolLimitNotice limit={{ kind: "explanations", limit }} standalone />
  ) : null;
}

function Refused({ refusal }: { refusal: Refusal }) {
  const t = useExtracted("askBox");

  return refusal.status === "limitReached" ? (
    <LimitLine limit={refusal} />
  ) : (
    <ChangeSaveError>{t("We couldn’t send your question. Try again.")}</ChangeSaveError>
  );
}

/**
 * Ask a question: typed words, a photo of a page or both become a short lesson that explains
 * them. A page is explained from what it says, privately: the explanation is the learner's alone.
 * The goal is named by the question's first line, cut to a title's length; the whole question is
 * what gets explained.
 */
export function AskBox({
  bar = false,
  id,
  note,
}: {
  /** Drawn as the public site's bar. */
  bar?: boolean;
  id?: string;
  note?: ReactNode;
}) {
  const t = useExtracted("askBox");
  const locale = useAppLocale();
  const router = useRouter();
  const playMissionDone = usePlayMissionDone();
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const thisPage = t({
    description:
      "The question asked for the learner when they attached a photo or a file to the Ask a question box and typed nothing: explain what's on it.",
    message: "Explain this page",
  });

  const explain = async ({ sourceIds, words }: { sourceIds: string[]; words: string }) => {
    const question = words || thisPage;
    const guest = await untilNavigation(ensureGuestSession()).catch(() => null);

    if (guest === LEFT) {
      return;
    }

    const outcome: CreateGoalsOutcome | typeof LEFT =
      guest?.status === "ready"
        ? await untilNavigation(
            createOnboardingGoalsAction({
              goals: [
                {
                  details: { question },
                  kind: "explain",
                  language: locale,
                  prompt: question,
                  title: getPastedTitle(question),
                },
              ],
              sourceIds,
              timeZone: getLocalTimeZone(),
            }),
          ).catch((): CreateGoalsOutcome => ({ status: "failed" }))
        : { status: "failed" };

    if (outcome === LEFT) {
      return;
    }

    if (outcome.status === "created") {
      playMissionDone(outcome.onboardingMissions, () => router.push(`/explain/${outcome.goalId}`));
      return;
    }

    setRefusal(
      outcome.status === "limitReached" ? { ...outcome, receivedAt: Date.now() } : outcome,
    );
  };

  const box = useToolBox({
    attach: GUEST_ATTACH_ACTIONS,
    language: locale,
    onFailed: () => setRefusal({ status: "failed" }),
    onSend: async (sent) => {
      setRefusal(null);
      await explain(sent);
    },
  });

  return (
    <div className="flex w-full flex-col gap-3" data-slot="ask-box">
      <ToolBar bar={bar}>
        <ToolBox
          attachLabel={t("Add a photo or a file")}
          box={box}
          classNames={bar ? TOOL_BAR_CLASS_NAMES : undefined}
          chips={<ToolAttachmentsSlot box={box} part="chips" standalone />}
          example={t({
            description:
              "The example in the Ask a question box, after “Explain”: something a student asks.",
            message: "how inflation works",
          })}
          id={id}
          label={t({
            description:
              "The Ask a question box starts with this word; the visitor types what to explain after it, as in “Explain how inflation works”.",
            message: "Explain",
          })}
          submit={t({ description: "The Ask a question box's button.", message: "Explain it" })}
        />
      </ToolBar>

      <ToolNoteSlot
        note={note}
        notices={<ToolAttachmentsSlot box={box} part="notices" standalone />}
        refused={refusal && <Refused refusal={refusal} />}
      />
    </div>
  );
}
