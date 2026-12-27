import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type LessonBriefParams } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";

export type LessonBriefExpected = {
  made: "drawing" | "tool";
  /** How many lessons its idea takes. Any number when absent. */
  lessons?: number;
};

type LessonBriefInput = OptionalCountry<
  Omit<LessonBriefParams, "analytics" | "libraryInput" | "model" | "reasoning" | "useFallback">
>;

type LessonBriefCase = TestCase<LessonBriefExpected, LessonBriefInput>;

function lesson(
  id: string,
  expected: LessonBriefExpected,
  input: Omit<LessonBriefInput, "chapterLessons">,
): LessonBriefCase {
  return { expected, id, userInput: { ...input, chapterLessons: [] } };
}

export const TEST_CASES: LessonBriefCase[] = [
  lesson(
    "en-offside",
    { lessons: 1, made: "drawing" },
    {
      chapterTitle: "Rules that decide goals",
      courseTitle: "Soccer rules",
      language: "en",
      lessonCanDo: "Tell why a goal was called off",
      lessonDescription: "Offside depends on where a player is when the ball is passed.",
      lessonTitle: "Offside",
      level: "beginner",
      skills: ["Decide whether a player is offside"],
    },
  ),
  lesson(
    "pt-media-aritmetica",
    { made: "drawing" },
    {
      chapterTitle: "Medidas de centro",
      country: "BR",
      courseTitle: "Estatística básica",
      language: "pt",
      lessonCanDo: "Calcular quanto cada um teria se o total fosse repartido",
      lessonDescription: "A média reparte o total em partes iguais.",
      lessonTitle: "Média aritmética",
      level: "beginner",
      skills: ["Calcular a média de um grupo de valores"],
    },
  ),
  lesson(
    "pt-justa-causa",
    { made: "drawing" },
    {
      chapterTitle: "Fim do contrato",
      country: "BR",
      courseTitle: "Direito do trabalho",
      language: "pt",
      lessonCanDo: "Reconhecer quando cabe justa causa",
      lessonDescription: "A dispensa por justa causa exige uma hipótese prevista em lei.",
      lessonTitle: "Dispensa por justa causa",
      level: "intermediate",
      skills: ["Conferir os requisitos de uma hipótese de justa causa"],
    },
  ),
  lesson(
    "en-chord-progressions",
    { made: "tool" },
    {
      chapterTitle: "Playing with others",
      courseTitle: "Guitar for beginners",
      language: "en",
      lessonCanDo: "Hear when a song changes chords",
      lessonDescription: "Listening for the moment a song moves from one chord to the next.",
      lessonTitle: "Hearing chord changes",
      level: "beginner",
      skills: ["Recognize a chord change by ear"],
    },
  ),
  lesson(
    "pt-juncoes-sql",
    { made: "tool" },
    {
      chapterTitle: "Consultas",
      country: "BR",
      courseTitle: "Banco de dados",
      language: "pt",
      lessonCanDo: "Buscar dados de duas tabelas",
      lessonDescription: "Junções e filtros recuperam registros de várias tabelas.",
      lessonTitle: "Junções e filtros em SQL",
      level: "intermediate",
      skills: ["Escrever uma consulta que junta duas tabelas"],
    },
  ),
  lesson(
    "pt-carta-de-apresentacao",
    { made: "tool" },
    {
      chapterTitle: "Procurar emprego",
      country: "BR",
      courseTitle: "Escrita no trabalho",
      language: "pt",
      lessonCanDo: "Escrever uma carta de apresentação",
      lessonDescription: "Escrever a própria carta pra uma vaga, do começo ao fim.",
      lessonTitle: "Sua carta de apresentação",
      level: "beginner",
      skills: ["Escrever uma carta de apresentação pra uma vaga"],
    },
  ),
];
