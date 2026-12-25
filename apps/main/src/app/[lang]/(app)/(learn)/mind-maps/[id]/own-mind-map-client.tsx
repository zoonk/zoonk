"use client";

import { MapMaker, MapRetry } from "@/components/tools/lazy-tool-boxes";
import { OWN_MIND_MAP_ACTIONS } from "@/lib/mind-maps/own-mind-map-actions";
import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { type OwnMindMapLinks } from "@zoonk/learn/mind-maps/own-mind-map-actions";
import { OwnMindMapScreen } from "@zoonk/learn/mind-maps/own-mind-map-screen";
import { getCarryingPaste } from "@zoonk/learn/onboarding/entry/carried-material";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { GoalFieldSubmit, useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useSendGoal } from "@zoonk/learner-web/lib/goals/use-send-goal";
import { useExtracted } from "next-intl";

function useLinks(): OwnMindMapLinks {
  const signUp = useSignUpHref();

  return {
    list: "/mind-maps",
    publicPage: (slug) => `/map/${slug}`,
    sharedPage: (code) => `/m/${code}`,
    signUp,
  };
}

/** The goal quotes the title as it's written: no rule can tell a name's capital from a sentence's. */
function UnderstandBox({ title }: { title: string }) {
  const t = useExtracted("mindMapMaker");
  const tGoal = useExtracted("publicGoal");
  const router = useRouter();
  const goal = useGoalFieldAction({ onSend: useSendGoal() });

  return (
    <ComposerBox
      defaultValue={t({
        description:
          "Written in the goal box under a finished mind map, after “I want to”, so the learner can build a study plan on the map's topic. {title} is the map's title, quoted whole: “I want to learn about “How small is an atom?””.",
        message: "learn about “{title}”",
        values: { title },
      })}
      example={title}
      goal={goal}
      label={tGoal("I want to")}
      onPaste={getCarryingPaste(() => router.push("/start"))}
    >
      <GoalFieldSubmit>{tGoal("Build my plan")}</GoalFieldSubmit>
    </ComposerBox>
  );
}

export function OwnMindMapClient({ guest, map }: { guest: boolean; map: OwnMindMapView }) {
  const router = useRouter();
  const links = useLinks();

  return (
    <OwnMindMapScreen
      actions={OWN_MIND_MAP_ACTIONS}
      goalBox={UnderstandBox}
      guest={guest}
      initial={map}
      links={links}
      maker={MapMaker}
      onDeleted={() => router.push("/mind-maps")}
      retry={MapRetry}
    />
  );
}
