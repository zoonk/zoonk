import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { type JsonLdObject } from "@zoonk/ui/components/json-ld";
import { getLessonDescription, getStepWords } from "./lesson-words";

const SCHEMA_CONTEXT = "https://schema.org";

/** Only a picture at an address of its own, which a search engine can ask for. */
function getImage(step: PlayableLibraryLesson["steps"][number]): string | undefined {
  const url = "image" in step ? step.image?.url : undefined;
  return url?.startsWith("https:") ? url : undefined;
}

/** The lesson as search engines read it: how to do one thing, step by step, or why it's worth it. */
export function getLessonJsonLd({
  company,
  course: { kind, language, minutes },
  lesson,
  url,
}: {
  company: { name: string; url: string };
  course: Pick<CompanyCourse, "kind" | "language" | "minutes">;
  lesson: PlayableLibraryLesson;
  url: string;
}): JsonLdObject {
  const { steps, title } = lesson;

  const about = {
    "@context": SCHEMA_CONTEXT,
    description: getLessonDescription(lesson),
    image: steps.map((step) => getImage(step)).find((image) => image !== undefined),
    inLanguage: language,
    name: title,
    url,
  };

  return kind === "howTo"
    ? {
        ...about,
        "@type": "HowTo",
        publisher: { "@type": "Organization", ...company },
        step: steps.map((step, index) => ({
          "@type": "HowToStep",
          image: getImage(step),
          position: index + 1,
          text: getStepWords(step),
        })),
        totalTime: `PT${String(minutes)}M`,
      }
    : {
        ...about,
        "@type": "LearningResource",
        isAccessibleForFree: true,
        learningResourceType: "Lesson",
        provider: { "@type": "Organization", ...company },
      };
}
