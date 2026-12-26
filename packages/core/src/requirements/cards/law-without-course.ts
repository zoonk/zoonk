import { type LawWithoutCourse } from "../requirement-contract";

type Words = LawWithoutCourse["name"];
type Languages = LawWithoutCourse["languages"];

const SILENT: Words = {
  de: "Das Gesetz sagt es nicht.",
  en: "The law doesn’t say.",
  es: "La ley no lo dice.",
  fr: "La loi ne le précise pas.",
  it: "La legge non lo dice.",
  pl: "Prawo tego nie określa.",
  pt: "A lei não diz.",
};

/** Said of a law we couldn't settle, so it says nothing of what the law names. */
const KEEP: Words = {
  de: "Haltet fest, wann es war, was dran war und wer dabei war.",
  en: "Keep the date, what was taught and who took it.",
  es: "Guarda la fecha, lo que se enseñó y quién participó.",
  fr: "Gardez la date, le contenu et le nom des participants.",
  it: "Conservate la data, gli argomenti e chi ha partecipato.",
  pl: "Warto zapisać datę, temat i listę osób.",
  pt: "Guarde a data, o que foi ensinado e quem participou.",
};

const NO_DOCUMENT: Words = {
  de: "Das Gesetz nennt kein Dokument. Haltet fest, wann es war, was dran war und wer dabei war.",
  en: "The law names no document. Keep the date, what was taught and who took it.",
  es: "La ley no nombra un documento. Guarda la fecha, lo que se enseñó y quién participó.",
  fr: "La loi ne cite aucun document. Gardez la date, le contenu et le nom des participants.",
  it: "La legge non indica un documento. Conservate la data, gli argomenti e chi ha partecipato.",
  pl: "Prawo nie wymienia dokumentu. Warto zapisać datę, temat i listę osób.",
  pt: "A lei não cita um documento. Guarde a data, o que foi ensinado e quem participou.",
};

function inTheirs(words: Words, languages: Languages): Words {
  return {
    en: words.en,
    ...Object.fromEntries(languages.map((language) => [language, words[language]])),
  };
}

type Known = Pick<
  LawWithoutCourse,
  "asks" | "id" | "languages" | "name" | "places" | "subject" | "texts" | "who"
> &
  Partial<Pick<LawWithoutCourse, "basis" | "changes" | "coming" | "offeredIn">> & {
    online?: LawWithoutCourse["online"];
    proof?: Partial<LawWithoutCourse["proof"]>;
    time?: Partial<LawWithoutCourse["time"]>;
    when: Partial<LawWithoutCourse["when"]> & Pick<LawWithoutCourse["when"], "words">;
  };

/** A law we have no course for. What isn't given here is what its text says nothing about. */
export function describeLaw({ proof, time, when, ...law }: Known): LawWithoutCourse {
  const isOpen = law.basis === "maybe";
  const silent = isOpen ? when.words : inTheirs(SILENT, law.languages);

  return {
    basis: "law",
    check: [],
    needs: [],
    notice: [],
    offeredIn: [],
    online: { from: [], words: silent },
    ...law,
    proof: {
      keep: [],
      shows: [],
      words: inTheirs(isOpen ? KEEP : NO_DOCUMENT, law.languages),
      ...proof,
    },
    time: { minimum: [], words: silent, ...time },
    when: { again: [], first: [], onChange: [], ...when },
  };
}
