import {
  type CheckQuestion,
  type ClassFigure,
  type ClassQuestions,
  type SchoolClass,
} from "@zoonk/ai/tasks/schools/school-class-schema";
import { type DraftedClass } from "./class-draft";
import { type PlanFinding } from "./school-unit-contract";

type Piece = PlanFinding["piece"];

const LETTERS = ["A", "B", "C", "D"] as const;

/** A drawing in words, for a reader who gets text. */
function describeFigure(figure: ClassFigure | null): string {
  return figure ? `[Drawing: ${JSON.stringify(figure)}]` : "";
}

/** What the class sees on the board while a question is read aloud. */
export function describeSetup({ board, figure }: Pick<CheckQuestion, "board" | "figure">): string {
  return [board && `${HEARD.board}${board}`, describeFigure(figure)].filter(Boolean).join("\n");
}

/** Every thing the class's figures draw. */
export function listClassLooks({ check, worksheet }: ClassQuestions): string[] {
  const figures = [...check, ...worksheet.exercises].flatMap(({ figure }) => figure ?? []);

  return figures.flatMap((figure) =>
    figure.kind === "grid" ? figure.marks.flatMap(({ look }) => look ?? []) : [],
  );
}

/** Who says it or where it is, before each text a student reader gets. It's ours, and never the class's. */
const HEARD = {
  asked: "The teacher asks: ",
  board: "On the board: ",
  read: "The teacher reads aloud: ",
  said: "The teacher says: ",
  sheet: "On the worksheet: ",
} as const;

/** A reader's words as the class would hold them. They copy what stood before a text along with it. */
export function withoutHeard(text: string): string {
  const before = Object.values(HEARD).find((words) => text.startsWith(words));
  return before ? text.slice(before.length) : text;
}

type StudentPiece = { piece: Piece; text: string };

/** What a student hears, sees and does in the class, in order. The rest is for the teacher. */
export function listStudentPieces({
  plan,
  questions,
}: {
  plan: SchoolClass;
  questions: ClassQuestions;
}): StudentPiece[] {
  const said = plan.steps.flatMap(({ board, say }) => {
    const text = [say && `${HEARD.said}${say}`, board && `${HEARD.board}${board}`]
      .filter(Boolean)
      .join("\n");

    return text ? [{ piece: "plan" as const, text }] : [];
  });

  const asked = questions.check.map((question) => ({
    piece: "check" as const,
    text: [
      `${HEARD.read}${question.question}`,
      describeSetup(question),
      ...question.options.map(({ text }, index) => `${LETTERS[index] ?? ""}) ${text}`),
    ]
      .filter(Boolean)
      .join("\n"),
  }));

  const printed = questions.worksheet.exercises.map(({ figure, items, text }) => ({
    piece: "worksheet" as const,
    text: [
      `${HEARD.sheet}${text}`,
      describeFigure(figure),
      ...items.map((item) =>
        [item.text, ...item.options.map((option) => `( ) ${option}`)].join(" "),
      ),
    ]
      .filter(Boolean)
      .join("\n"),
  }));

  return [
    ...said,
    { piece: "activity" as const, text: `${HEARD.asked}${plan.activity.question}` },
    ...asked,
    ...printed,
  ];
}

/** Every text of a class, by the piece it's in. */
export function listClassTexts({
  atHome,
  plan,
  questions,
}: Pick<DraftedClass, "atHome" | "plan" | "questions">): { piece: Piece; text: string }[] {
  const { activity, ...rest } = plan;

  const toTexts = (piece: Piece, value: unknown): { piece: Piece; text: string }[] => {
    if (typeof value === "string") {
      return [{ piece, text: value }];
    }

    return typeof value === "object" && value !== null
      ? Object.values(value).flatMap((entry) => toTexts(piece, entry))
      : [];
  };

  return [
    ...toTexts("plan", rest),
    ...toTexts("activity", activity),
    ...toTexts("check", questions.check),
    ...toTexts("worksheet", questions.worksheet),
    ...toTexts("home", atHome),
  ];
}
