import { type TestCase } from "@/lib/types";
import { type SketchEvidence } from "@zoonk/ai/tasks/grading/sketch-feedback";

export type Drawing = {
  language: string;
  prompt: string;
  relations: string[];
  lines: string;
  surface: "pad" | "paper" | "photo" | "blurred";
};

const vessel = "M108 129 L112 365 Q206 397 317 363 L316 128";
const rim = "M108 129 C108 73 317 71 316 128 C316 184 109 181 108 129 Z";
const joined = "M316 174 C454 138 445 315 318 310";
const loose = "M363 174 C489 138 490 315 367 310";

const other =
  "M250 61 L291 198 L446 197 L326 279 L375 431 L250 346 L124 431 L174 279 L54 197 L205 198 Z";

const cases: [string, string, SketchEvidence["subject"], boolean[], Drawing["surface"]][] = [
  ["complete", vessel + rim + joined, "drawing", [true, true, true], "pad"],
  ["floating", vessel + rim + loose, "drawing", [true, true, false], "pad"],
  ["closed", `${vessel} L108 129${joined}`, "drawing", [true, false, true], "pad"],
  ["unrelated", other, "unrelated", [], "pad"],
  ["blank", "", "blank", [], "pad"],
  ["blurred", vessel + rim + joined, "unreadable", [], "blurred"],
  ["photo", vessel + rim + joined, "drawing", [true, true, true], "photo"],
  ["photo-gap", vessel + rim + loose, "drawing", [true, true, false], "photo"],
  ["paper", vessel + rim + joined, "drawing", [true, true, true], "paper"],
  ["paper-gap", vessel + rim + loose, "drawing", [true, true, false], "paper"],
];

const tasks = [
  {
    language: "pt",
    prompt: "Desenhe uma caneca com poucas linhas.",
    relations: [
      "O corpo lembra um retângulo.",
      "Um oval mostra a abertura no alto.",
      "A curva da alça toca o corpo nas duas pontas.",
    ],
  },
  {
    language: "en",
    prompt: "Sketch a mug in a few lines.",
    relations: [
      "The body looks rectangular.",
      "An oval shows the opening at the top.",
      "A curved handle touches the body at both ends.",
    ],
  },
];
export const TEST_CASES: TestCase<SketchEvidence, Drawing>[] = tasks.flatMap((task) =>
  cases.map(([name, lines, subject, present, surface]) => ({
    expected: { present, subject },
    id: `${task.language}-${name}`,
    userInput: { ...task, lines, surface },
  })),
);
