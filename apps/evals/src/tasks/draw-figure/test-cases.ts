import { type TestCase } from "@/lib/types";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";

export type DrawFigureCaseInput = {
  brief: string | null;
  form: DrawnForm;
  language: string;
  lessonTitle: string;
  screen: { text: string; title: string | null };
};

/** Every number the screen gives that the drawing should show. */
export type DrawFigureExpected = { numbers: number[] };

type DrawFigureCase = TestCase<DrawFigureExpected, DrawFigureCaseInput>;

export const TEST_CASES: DrawFigureCase[] = [
  {
    expected: { numbers: [4, 2] },
    id: "en-vector-displacement",
    language: "en",
    userInput: {
      brief: null,
      form: "diagram",
      language: "en",
      lessonTitle: "Vectors as displacements",
      screen: {
        text: "You walk from the park gate **A** to the fountain **B**. The fountain is 4 steps east and 2 steps north of the gate. That walk is a **vector**: it has a size and a direction, written ⟨4, 2⟩.",
        title: "From the gate to the fountain",
      },
    },
  },
  {
    expected: { numbers: [3, 1, 1, 2] },
    id: "en-adding-vectors",
    language: "en",
    userInput: {
      brief: null,
      form: "explorable",
      language: "en",
      lessonTitle: "Adding vectors",
      screen: {
        text: "A boat moves ⟨3, 1⟩ under its motor while the river pushes it ⟨1, 2⟩. Put the second arrow's tail on the first arrow's tip: the arrow from the start to the last tip is the sum, ⟨4, 3⟩.",
        title: "Tip to tail",
      },
    },
  },
  {
    expected: { numbers: [1000, 5] },
    id: "pt-compound-interest",
    language: "pt",
    userInput: {
      brief: null,
      form: "chart",
      language: "pt",
      lessonTitle: "Juros compostos",
      screen: {
        text: "Você aplica R$ 1.000 a 5% ao ano. No fim de cada ano, os juros entram no saldo, e no ano seguinte rendem juros também. Por isso o saldo cresce cada vez mais rápido.",
        title: "Juros sobre juros",
      },
    },
  },
  {
    expected: { numbers: [] },
    id: "en-brief-unit-circle",
    language: "en",
    userInput: {
      brief:
        "A point on a circle of radius 1 at angle θ, with its height sin θ and its sideways distance cos θ drawn as two lines, θ from 0° to 90°",
      form: "diagram",
      language: "en",
      lessonTitle: "Sine and cosine",
      screen: {
        text: "On a circle of radius 1, the height of a point is the **sine** of its angle and its sideways distance is the **cosine**.",
        title: null,
      },
    },
  },
];
