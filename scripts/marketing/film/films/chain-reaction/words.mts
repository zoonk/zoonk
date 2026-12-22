import { type Lang } from "../../stage.mts";

/** Every word laid over the film. The phones carry their own. Portuguese is written, not translated. */
export const WORDS = {
  en: {
    algebra: "Algebra",
    cover: "One thing\nleads to\nanother.",
    end: "One thing leads\nto another.",
    exam: "Exams",
    gravity: "Gravity",
    history: "History",
    music: "Music",
    plain: "Learn anything,\none step at a time.",
    speak: "Speaking Spanish",
  },
  pt: {
    algebra: "Álgebra",
    cover: "Uma coisa\nleva à\noutra.",
    end: "Uma coisa\nleva à outra.",
    exam: "Provas",
    gravity: "Gravidade",
    history: "História",
    music: "Música",
    plain: "Aprenda de tudo,\num passo de cada vez.",
    speak: "Conversação em inglês",
  },
} as const satisfies Record<Lang, Record<string, string>>;
