"use client";

import { type SkillTestTarget } from "@zoonk/core/skill-tests/skill-test-contract";
import { getLanguageName } from "@zoonk/utils/languages";
import { useAppLocale } from "../_utils/locale";
import { useLevelName } from "../course/use-level-name";

/** What a test is of, in the learner's language: a course or a language, and its level. */
export function useSkillTestName() {
  const locale = useAppLocale();
  const getLevel = useLevelName();

  return ({ target, title }: { target: SkillTestTarget; title: string | null }) =>
    target.kind === "course"
      ? { level: getLevel(target.courseLevel, null), title: title ?? "" }
      : {
          level: target.level,
          title: getLanguageName({ targetLanguage: target.targetLanguage, userLanguage: locale }),
        };
}
