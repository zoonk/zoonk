import { toSchoolSearch } from "../official-schools/official-school";
import { type ImportContent } from "./import-content";

const toWords = (text: string) => toSchoolSearch(text).split(" ").filter(Boolean);

/**
 * A list without these people: every line that names one of them is empty and stays where it was, since an answer finds
 * its line by its number. The others keep theirs.
 */
export function forgetLines(
  { answers, duolingo, filled, sheets, ...rest }: ImportContent,
  { ids, names }: { ids: readonly string[]; names: readonly string[] },
): ImportContent {
  const searched = names.map((name) => toWords(name)).filter((words) => words.length > 0);

  const isTheirs = (text: string) => {
    const words = new Set(toWords(text));
    return searched.some((name) => name.every((word) => words.has(word)));
  };

  const gone = new Set(
    sheets.flatMap(({ rows }, sheet) =>
      rows.flatMap((row, index) => (isTheirs(row.join(" ")) ? [`${sheet}.${index + 1}`] : [])),
    ),
  );

  return {
    ...rest,
    answers: {
      ...answers,
      rows: Object.fromEntries(
        Object.entries(answers.rows).filter(
          ([id, { name = "" }]) => !gone.has(id) && !isTheirs(name),
        ),
      ),
    },
    duolingo: duolingo?.map((line) => (isTheirs(line.name) ? { ...line, name: "" } : line)),
    filled: filled.filter(({ id }) => !ids.includes(id)),
    sheets: sheets.map(({ name, rows }, sheet) => ({
      name,
      rows: rows.map((row, index) => (gone.has(`${sheet}.${index + 1}`) ? row.map(() => "") : row)),
    })),
  };
}
