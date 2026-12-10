"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { GoalForm } from "@/components/public/goal-form";
import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import { getPathname, useRouter } from "@/i18n/navigation";
import { OWN_MIND_MAP_ACTIONS } from "@/lib/mind-maps/own-mind-map-actions";
import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type OwnMindMapLinks, OwnMindMapScreen } from "@zoonk/learn/mind-maps/own-mind-map-screen";
import { useExtracted } from "next-intl";
import { useMemo } from "react";

function useLinks(): OwnMindMapLinks {
  const locale = useAppLocale();
  const signUp = useSignUpHref();

  return useMemo(() => {
    const whole = (href: string) => `${globalThis.location.origin}${href}`;
    const publicPage = (slug: string) => getPathname({ href: `/map/${slug}`, locale });

    return {
      list: "/mind-maps",
      publicPage,
      publicUrl: (slug) => whole(publicPage(slug)),
      sharedUrl: (code) => whole(getPathname({ href: `/m/${code}`, locale })),
      signUp,
      upgrade: "/subscription",
    };
  }, [locale, signUp]);
}

/**
 * A title read mid-sentence: no closing mark, and its first capital lowered unless it starts a
 * name like "DNA", or German, which capitalizes every noun.
 */
function inSentence({ locale, title }: { locale: string; title: string }) {
  const words = title.replace(/[.?!]+$/u, "");
  const lower = locale !== "de" && /^\p{Lu}\p{Ll}/u.test(words);
  return lower ? words.charAt(0).toLocaleLowerCase(locale) + words.slice(1) : words;
}

/** A title asked as a question can't follow a verb in a sentence, so the goal quotes it whole. */
function isQuestion(title: string) {
  return /[?？¿]/u.test(title);
}

function UnderstandBox({ title }: { title: string }) {
  const t = useExtracted("mindMapMaker");
  const locale = useAppLocale();

  const goal = isQuestion(title)
    ? t({
        description:
          "Written in the goal box under a finished mind map, after “I want to”, so the learner can build a study plan on the map's topic. {title} is the map's title, a question, quoted whole: “I want to learn about “How small is an atom?””.",
        message: "learn about “{title}”",
        values: { title },
      })
    : t({
        description:
          "Written in the goal box under a finished mind map, after “I want to”, so the learner can build a study plan on the map's topic. {title} is the map's title.",
        message: "understand {title}",
        values: { title: inSentence({ locale, title }) },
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

function RetryMaker({ words }: { words: string | null }) {
  return <MapMaker defaultWords={words} />;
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
      maker={RetryMaker}
      onDeleted={() => router.push("/mind-maps")}
    />
  );
}
