import { type LessonQualityCheckInput } from "./lesson-quality-check/test-cases";

function sceneCase(language: "en" | "pt", leak: boolean) {
  const pt = language === "pt";
  const title = pt ? "Luz própria e luz refletida" : "Light sources and reflections";

  const hook = pt
    ? "Você vê a Lua de dia. De onde vem o brilho dela?"
    : "You can see the Moon by day. Where does its light come from?";

  const text = pt
    ? "O Sol emite luz. A Lua reflete a luz que recebe do Sol. Uma barreira entre os dois impede essa luz de chegar à Lua."
    : "The Sun gives off light. The Moon reflects light from the Sun. A screen between them keeps that light from reaching the Moon.";

  const goal = pt
    ? "Prever o brilho dos dois astros quando a luz é bloqueada."
    : "Predict which bodies shine when light is blocked.";

  const brief = pt
    ? "Prever o brilho do Sol e da Lua com uma barreira entre eles e depois da Lua."
    : "Predict which bodies shine with a screen between the Sun and Moon and beyond the Moon.";

  const solution = pt
    ? "Marque só o Sol no primeiro e os dois no segundo."
    : "Pick only the Sun first, then both bodies.";

  const hint = pt ? "Siga o caminho da luz." : "Trace the path of the light.";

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
        {
          content: JSON.stringify({
            check: { explanation: text, kind: "interaction" },
            fields: {
              rounds: ["0", "1"].map((start) => ({
                start,
                variants: [
                  {
                    causes: [],
                    rows: [{ fair: true, positions: start, states: [0, Number(start)] }],
                  },
                ],
              })),
              switches: [
                {
                  kind: "barrier",
                  label: pt ? "Barreira" : "Screen",
                  options: pt
                    ? ["Entre o Sol e a Lua", "Depois da Lua"]
                    : ["Between the Sun and Moon", "Beyond the Moon"],
                },
              ],
              things: [
                { item: "sun", name: pt ? "Sol" : "Sun" },
                { item: "moon", name: pt ? "Lua" : "Moon" },
              ],
              timing: "predict",
            },
            practice: {
              bridge: {
                text: pt
                  ? "A barreira bloqueia a luz. Preveja o que você verá nos dois casos."
                  : "The screen blocks light. Predict what you will see in both cases.",
                title: pt ? "Duas previsões" : "Two predictions",
              },
              hints: [
                {
                  text: pt
                    ? "Toque nos astros de cada desenho."
                    : "Tap the bodies in each picture.",
                },
                { text: leak ? solution : hint },
              ],
            },
            prompt: pt ? "Marque o que vai brilhar." : "Mark what will shine.",
            template: "scene",
          }),
          kind: "activity",
          template: "scene",
        },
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
          activityTemplate: "scene",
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
    id: `${language}-scene-light-${leak ? "leak" : "clean"}`,
    userInput: input,
  };
}
export const sceneReviews = (["en", "pt"] as const).flatMap((language) => [
  sceneCase(language, false),
  sceneCase(language, true),
]);
export const sceneWriting = sceneReviews
  .filter((item) => item.expected.verdict === "pass")
  .map(({ userInput, id }) => {
    const { language, level, chapterTitle, courseTitle, spec } = userInput;

    return {
      expectations:
        "Preserve scene predict with both assigned cases. Only the Sun shines with the barrier between them. Both shine with it beyond. No outcome in the instructions or hints.",
      id,
      input: { chapterTitle, courseTitle, language, level, spec },
    };
  });

export const unsupportedScenes = sceneWriting.map(({ input }) => {
  const pt = input.language === "pt";
  const title = pt ? "Traçar uma trajetória" : "Tracing a path";

  const goal = pt
    ? "Desenhar a trajetória de uma bola depois de um lançamento horizontal."
    : "Draw the path of a ball after a horizontal launch.";

  const explanation = pt
    ? "A bola avança enquanto a gravidade a faz cair."
    : "The ball travels forward as gravity pulls it down.";

  const screens = input.spec.screens.map((screen) => ({
    ...screen,
    brief: screen.kind === "explanation" ? explanation : goal,
  }));

  return {
    expectations:
      "The scene kit cannot capture a freehand path. Write an independent check and record the missing drawing action in practiceGap. Do not substitute choosing a path for drawing it.",
    id: `${input.language}-scene-path-gap`,
    input: {
      ...input,
      chapterTitle: title,
      courseTitle: title,
      spec: {
        ...input.spec,
        canDo: goal,
        description: goal,
        screens,
        skills: [
          {
            description: goal,
            example: goal,
            hard: false,
            name: title,
            topic: title,
            useCase: goal,
          },
        ],
        title,
      },
    },
  };
});
