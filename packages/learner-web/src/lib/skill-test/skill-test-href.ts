import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type SkillTestTarget } from "@zoonk/core/skill-tests/skill-test-contract";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";

const RUN_PARAM = "run";
const PROFILE_SKILL_PARAM = "skill";

/** `profileSkillId` is the skill they typed that the test is for, which a pass takes the place of. */
export function skillTestHref({
  generationId,
  profileSkillId,
  target,
}: {
  generationId?: string;
  profileSkillId?: string;
  target: SkillTestTarget;
}) {
  const query = new URLSearchParams(
    target.kind === "course"
      ? { course: target.courseId, level: target.courseLevel }
      : { language: target.targetLanguage, level: target.level },
  );

  if (profileSkillId) {
    query.set(PROFILE_SKILL_PARAM, profileSkillId);
  }

  if (generationId) {
    query.set(RUN_PARAM, generationId);
  }

  return `/skill-test?${query}` as const;
}

/** The test of the level a certificate is for, until it's passed. */
export function certificateTestHref({
  courseId,
  courseLevel,
  level,
  targetLanguage,
  testedAt,
}: OwnedCertificateFacts) {
  if (testedAt) {
    return null;
  }

  if (courseId && courseLevel) {
    return courseLevel === "overview"
      ? null
      : skillTestHref({ target: { courseId, courseLevel, kind: "course" } });
  }

  return targetLanguage && level && isTTSSupportedLanguage(targetLanguage)
    ? skillTestHref({ target: { kind: "languageLevel", level, targetLanguage } })
    : null;
}

function readOne(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

/** What an address asks to be tested on, still to be checked against what there is. */
export function readSkillTestQuery(query: Record<string, string | string[] | undefined>) {
  return {
    courseId: readOne(query.course),
    generationId: readOne(query[RUN_PARAM]) ?? null,
    level: readOne(query.level),
    profileSkillId: readOne(query[PROFILE_SKILL_PARAM]),
    targetLanguage: readOne(query.language),
  };
}
