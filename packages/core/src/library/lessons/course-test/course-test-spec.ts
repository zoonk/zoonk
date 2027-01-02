import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

/** As many as the test of a law's course. A longer course asks one of each lesson. */
const QUESTIONS = 10;
const MINUTES = 5;

export type TestedLesson = {
  canDo: string;
  description: string;
  /** The rules it teaches, in the document's words. */
  rules: readonly string[];
  /** The skill its questions train. */
  skill: string;
  title: string;
};

function toBrief({ canDo, description, rules, title }: TestedLesson, turn: number): string {
  const rule = rules.length > 0 ? rules[turn % rules.length] : null;

  return [
    `Ask whether they can do what "${title}" teaches: ${canDo}.`,
    rule ? `The answer turns on this: ${rule}` : `It teaches this: ${description}`,
  ].join(" ");
}

/**
 * What a course's last questions are about, planned by code: every lesson is asked about, in the course's order,
 * and the ones that hold more rules turn on another rule each time.
 */
export function planCourseTest({
  about,
  lessons,
  title,
}: {
  about: string;
  lessons: readonly TestedLesson[];
  title: string;
}): LessonSpec {
  const count = Math.max(QUESTIONS, lessons.length);

  const places = Array.from({ length: count }, (_, at) =>
    Math.floor((at * lessons.length) / count),
  );

  return {
    canDo: about,
    description: about,
    estimatedMinutes: MINUTES,
    screens: places.flatMap((place, at) => {
      const lesson = lessons[place];

      return lesson
        ? [
            {
              activityTemplate: null,
              brief: toBrief(lesson, at - places.indexOf(place)),
              kind: "check" as const,
              skills: [place],
              visual: null,
              visualKind: "none" as const,
            },
          ]
        : [];
    }),
    skills: lessons.map(({ canDo, description, skill }) => ({
      description: canDo,
      example: description,
      hard: false,
      name: skill,
      topic: title,
      useCase: canDo,
    })),
    title,
  };
}
