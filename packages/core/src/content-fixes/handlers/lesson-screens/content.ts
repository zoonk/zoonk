import { isDeepStrictEqual } from "node:util";
import { checkScreenContentChange } from "../../screen-content-rules";
import { prepareScreenContent } from "../screen-content";
import { type mapIdeas } from "./ideas";
import { asksTheSame } from "./practice-link";
import { type Screen, type ScreenList } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { type resolveVocabulary } from "./vocabulary";

type Entry = ScreenList["screens"][number];
type Vocabulary = Awaited<ReturnType<typeof resolveVocabulary>>;

function withoutPicture({ image: _image, ...content }: Screen["content"]): Screen["content"] {
  return content;
}

function validateEdit({
  byCompany,
  content,
  original,
  kind,
  language,
  namesSources,
  path,
  picture,
  problems,
  tables,
}: {
  byCompany: boolean;
  content: Screen["content"];
  original?: Screen["content"];
  kind: Screen["kind"];
  language: string | null;
  namesSources: boolean;
  path: string;
  picture?: boolean;
  problems: string[];
  tables: ScreenLesson["tables"];
}): Screen["content"] {
  const { content: resolved, problem: invalid } = prepareScreenContent({
    before: original,
    content,
    kind,
    language,
    namesSources,
    tables,
  });

  if (invalid) {
    problems.push(`${path}: ${invalid}. Correct the screen's fields.`);
  }

  if (!original || byCompany) {
    return resolved;
  }

  const verdict = checkScreenContentChange({
    after: picture ? withoutPicture(resolved) : resolved,
    before: picture ? withoutPicture(original) : original,
    keyedElsewhere: false,
    kind,
  });

  if (!verdict.ok) {
    problems.push(`${path}: ${verdict.problem} Replace the screen if its structure changes.`);
  }

  return resolved;
}

type Context = {
  /** A company changes anything in its screens: each becomes a new row, which nobody is answering. */
  byCompany: boolean;
  entry: Entry;
  language: string | null;
  /** Its charts say who counted, since the company answers for its own page. */
  namesSources: boolean;
  screen: Screen;
  original?: Screen;
  numeric: boolean;
  list: ScreenList;
  vocabulary: Vocabulary;
  map: ReturnType<typeof mapIdeas>;
  path: string;
  problems: string[];
  tables: ScreenLesson["tables"];
};

function setSummary({
  screen,
  list,
  map,
  entry,
  original,
  path,
  problems,
}: Omit<Context, "byCompany" | "language" | "namesSources" | "numeric" | "tables" | "vocabulary">) {
  if (screen.kind === "summary" && list.ideas) {
    screen.content = { ideas: map.ideas.map(({ text }) => ({ text })) };
  }

  if (
    screen.kind === "summary" &&
    !list.ideas &&
    map.ideas.length > 0 &&
    (entry.content || !original) &&
    !isDeepStrictEqual(
      screen.content.ideas,
      map.ideas.map(({ text }) => ({ text })),
    )
  ) {
    problems.push(
      `${path}.content.ideas: supply the final map in setScreens.ideas to change its closing summary.`,
    );
  }
}

function setSpokenContent({
  screen,
  entry,
  original,
  list,
  vocabulary,
  path,
  problems,
}: Omit<Context, "byCompany" | "language" | "map" | "namesSources" | "numeric" | "tables">) {
  if (
    screen.kind !== "spokenAnswer" ||
    !screen.sentenceId ||
    !(entry.content || !original || list.sentences)
  ) {
    return;
  }

  const row = vocabulary.sentences.find(({ id }) => id === screen.sentenceId);

  if (!row) {
    return;
  }

  const fields = {
    romanization: row.romanization,
    targetText: row.sentence,
    translation: row.translation,
  };

  if (
    entry.content &&
    Object.entries(fields).some(
      ([key, value]) =>
        entry.content?.[key] !== undefined &&
        entry.content[key] !== original?.content[key] &&
        entry.content[key] !== value,
    )
  ) {
    problems.push(`${path}.content: edit copied sentence fields in sentences.`);
  }

  const { romanization: _previous, ...content } = screen.content;

  screen.content = {
    ...content,
    targetText: row.sentence,
    translation: row.translation,
    ...(row.romanization && { romanization: row.romanization }),
  };
}

export function setContent({
  byCompany,
  entry,
  language,
  namesSources,
  screen,
  original,
  numeric,
  list,
  vocabulary,
  map,
  path,
  problems,
  tables,
}: Context) {
  if (screen.wordId && !vocabulary.wordRefs.has(screen.wordId)) {
    problems.push(`${path}.word: keep this word in words or remove the screen.`);
  }

  if (screen.sentenceId && !vocabulary.sentenceRefs.has(screen.sentenceId)) {
    problems.push(`${path}.sentence: keep this sentence in sentences or remove the screen.`);
  }

  setSpokenContent({ entry, list, original, path, problems, screen, vocabulary });
  setSummary({ entry, list, map, original, path, problems, screen });

  if (entry.attachment || entry.content || entry.picture || !original) {
    screen.content = validateEdit({
      byCompany,
      content: screen.content,
      kind: screen.kind,
      language,
      namesSources,
      original: original?.content,
      path: `${path}.content`,
      picture: Boolean(entry.picture),
      problems,
      tables,
    });
  }

  if (numeric && original && entry.content && !asksTheSame(entry.content, original.content)) {
    problems.push(
      `${path}.content: replace the linked numeric check with a numeric question so practice grades the same problem.`,
    );
  }
}
