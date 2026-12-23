import { findCodeFences } from "@zoonk/utils/code-fence";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { findLanguage } from "../../activities/programs/program-languages";
import { type LessonScreenToSave } from "./save-lesson-content";

const languages = [
  "ABAP",
  "Ada",
  "APL",
  "Clojure",
  "Crystal",
  "Elm",
  "Forth",
  "GDScript",
  "Groovy",
  "MATLAB",
  "Mojo",
  "Nim",
  "Objective-C",
  "PowerShell",
  "Racket",
  "Scheme",
  "Smalltalk",
  "Solidity",
  "VBA",
  "Verilog",
  "VHDL",
  "Visual Basic",
  "Zig",
];

const readingLanguages = new Map<string, string>([
  ...languages.map((name) => [name.toLowerCase(), name] as const),
  ["clj", "Clojure"],
  ["objc", "Objective-C"],
  ["ps1", "PowerShell"],
  ["pwsh", "PowerShell"],
  ["sol", "Solidity"],
  ["vb", "Visual Basic"],
  ["visual-basic", "Visual Basic"],
]);

function missingRunner(tag: string) {
  const name = readingLanguages.get(tag);
  return name && !findLanguage(tag) && !findLanguage(name) ? name : null;
}

type Screen = Pick<LessonScreenToSave, "kind" | "content">;

function exerciseText({ content, kind }: Screen) {
  if (kind === "check") {
    return [getString(content, "question"), getString(content, "context")];
  }

  if (
    kind !== "activity" ||
    !isJsonObject(content) ||
    (content.template !== "findError" && content.template !== "processOrder")
  ) {
    return [];
  }

  const steps =
    isJsonObject(content.fields) && Array.isArray(content.fields.steps) ? content.fields.steps : [];

  return [
    getString(content, "prompt"),
    getString(content.fields, "problem"),
    ...steps.map((step) => getString(step, "text")),
  ];
}

export function unmetCodeLanguages(screens: Screen[]) {
  const names = new Set<string>();

  for (const text of screens
    .flatMap((screen) => exerciseText(screen))
    .filter((value) => value !== null)) {
    for (const { closed, code, language } of findCodeFences(text.split("\n"))) {
      const name = closed && code.trim() && language && missingRunner(language);

      if (name) {
        names.add(name);
      }
    }
  }

  return [...names].toSorted();
}
