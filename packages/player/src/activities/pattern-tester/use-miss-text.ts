import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { useExtracted } from "next-intl";
import { type PatternMiss } from "./pattern-state";

const SHOWN_START = 12;

function tail(text: string): string {
  return text.length > SHOWN_START ? `…${text.slice(-SHOWN_START)}` : text;
}

function asCode(text: string): string {
  return `\`${text.replaceAll("`", "'")}\``;
}

/** What to look at next, on the first example the pattern got wrong. `names` are the ones it has. */
export function useMissText(names: readonly string[]) {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatNumber();

  return function textFor(miss: PatternMiss): string {
    switch (miss.kind) {
      case "matched":
        return t("{sample} got in, and it should stay out.", { sample: asCode(miss.sample) });
      case "unmatched":
        return t("{sample} stayed out, and it should get in.", { sample: asCode(miss.sample) });
      case "result":
        return t("With {inputs} it should give {expected}. Yours gives {value}.", {
          expected: format(miss.expected),
          inputs: miss.inputs
            .map(({ name, value }) => asCode(`${name} = ${format(value)}`))
            .join(", "),
          value: miss.value === null ? "—" : format(miss.value),
        });
      case "openBracket":
        return t("Close the bracket, then test it again.");
      case "unfinished":
        return t("It stops halfway. Finish it, then test it again.");
      case "unsafe":
        return t("Don’t repeat a repeating group");
      case "unknownName":
        return t({
          description:
            "Under a formula field. {name} is a letter or cell the learner typed that the task doesn't have, like x; {names} lists the ones it has, like p, or A1 and B1.",
          message: "There’s no {name} in this task. Use {names}.",
          values: {
            name: miss.name,
            names: new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(
              names,
            ),
          },
        });
      case "unreadable":
        return miss.readUpTo
          ? t({
              description:
                "Under a formula field. {start} is the start of the learner's formula, up to the part that can't be read.",
              message: "Can’t read what comes after “{start}”.",
              values: { start: tail(miss.readUpTo) },
            })
          : t("Can’t read this formula.");
      default:
        return miss satisfies never;
    }
  };
}
