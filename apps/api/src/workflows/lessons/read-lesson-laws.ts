import { type ContentAnalytics } from "../_shared/content-analytics";
import { lookUpNamedSources, toNamedSources } from "../research/named-sources";
import {
  linkLessonSourcesStep,
  nameLessonLawsStep,
  replanUnsourcedLessonStep,
} from "./steps/lesson-laws-step";

/** A law or guideline that can't be named, found or read leaves the lesson to go on without it. */
export async function readLessonLaws(input: {
  analytics?: ContentAnalytics;
  lessonId: string;
  workflowRunId: string;
}): Promise<void> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The lesson is planned again without official text, as one with no law found is.
  const [named] = await Promise.allSettled([nameLessonLawsStep(input)]);

  if (named.status === "rejected") {
    await replanUnsourcedLessonStep(input.lessonId);
    return;
  }

  const sources = named.value ? toNamedSources(named.value) : [];

  if (!named.value || sources.length === 0) {
    return;
  }

  const { analytics, prompt, reader } = named.value;
  const { found } = await lookUpNamedSources({ analytics, named: sources, reader });

  await linkLessonSourcesStep({ found, lessonId: input.lessonId, prompt });
}
