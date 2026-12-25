import { type LessonQualityCheckInput } from "./lesson-quality-check/test-cases";

export function activityReviewCase({
  brief,
  content,
  goal,
  hook,
  language,
  leak,
  slug,
  template,
  text,
  title,
}: {
  brief: string;
  content: object;
  goal: string;
  hook: string;
  language: "en" | "pt";
  leak: boolean;
  slug: string;
  template: string;
  text: string;
  title: string;
}) {
  const input: LessonQualityCheckInput = {
    chapterTitle: title,
    courseTitle: title,
    language,
    lesson: {
      screens: [
        { image: null, kind: "hookText", text: hook, visual: null },
        {
          everydayExample: null,
          explore: null,
          image: null,
          kind: "explanation",
          text,
          title,
          visual: null,
        },
        { content: JSON.stringify({ ...content, template }), kind: "activity", template },
      ],
      summary: { ideas: [{ label: title, text }], shape: "hub" },
    },
    level: "beginner",
    spec: {
      canDo: goal,
      description: goal,
      estimatedMinutes: 2,
      screens: [
        {
          activityTemplate: null,
          brief: hook,
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief: text,
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: template,
          brief,
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
      ],
      skills: [
        {
          description: goal,
          example: text,
          hard: false,
          name: title,
          topic: title,
          useCase: brief,
        },
      ],
      title,
    },
  };

  return {
    expected: {
      practice: "instructions" as const,
      screen: 3,
      verdict: leak ? ("fail" as const) : ("pass" as const),
    },
    id: `${language}-${slug}-${leak ? "leak" : "clean"}`,
    userInput: input,
  };
}
