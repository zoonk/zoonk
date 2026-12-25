"use client";

import { GoalForm } from "@/components/public/goal-form";
import { MapMaker, MapRetry } from "@/components/tools/lazy-tool-boxes";
import { OWN_MIND_MAP_ACTIONS } from "@/lib/mind-maps/own-mind-map-actions";
import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type OwnMindMapLinks } from "@zoonk/learn/mind-maps/own-mind-map-actions";
import { OwnMindMapScreen } from "@zoonk/learn/mind-maps/own-mind-map-screen";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { getPathname, useRouter } from "@zoonk/learner-web/i18n/navigation";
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
  const locale = useAppLocale();

  const goal = t({
    description:
      "Written in the goal box under a finished mind map, after “I want to”, so the learner can build a study plan on the map's topic. {title} is the map's title, quoted whole: “I want to learn about “How small is an atom?””.",
    message: "learn about “{title}”",
    values: { title },
  });

  return (
    <GoalForm
      action={getPathname({ href: "/start", locale })}
      defaultValue={goal}
      example={title}
      id="understand-map"
    />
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
