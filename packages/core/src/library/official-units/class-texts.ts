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
  return [board && `On the board: ${board}`, describeFigure(figure)].filter(Boolean).join("\n");
}

/** Every thing the class's figures draw. */
export function listClassLooks({ check, worksheet }: ClassQuestions): string[] {
  const figures = [...check, ...worksheet.exercises].flatMap(({ figure }) => figure ?? []);

  return figures.flatMap((figure) =>
    figure.kind === "grid" ? figure.marks.flatMap(({ look }) => look ?? []) : [],
  );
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
    const text = [say && `The teacher says: ${say}`, board && `On the board: ${board}`]
      .filter(Boolean)
      .join("\n");

    return text ? [{ piece: "plan" as const, text }] : [];
  });

  const asked = questions.check.map((question) => ({
    piece: "check" as const,
    text: [
      `The teacher reads aloud: ${question.question}`,
      describeSetup(question),
      ...question.options.map(({ text }, index) => `${LETTERS[index] ?? ""}) ${text}`),
    ]
      .filter(Boolean)
      .join("\n"),
  }));

  const printed = questions.worksheet.exercises.map(({ figure, items, text }) => ({
    piece: "worksheet" as const,
    text: [
      `On the worksheet: ${text}`,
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
    { piece: "activity" as const, text: `The teacher asks: ${plan.activity.question}` },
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
