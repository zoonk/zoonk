import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ExampleLessons } from "./example-set";
import { getLocaleExampleSet } from "./locale-example-sets";

/** What an exam asks for, so a page that sells one part only shows exams that have it. */
type ExamPart = "essay" | "math" | "reading" | "speaking";

/**
 * An exam people in one country study for, written in that page's language: the chip's name, the
 * goal it writes after "I want to", and the lessons its plan opens on.
 */
export type ExampleExam = {
  goal: string;
  id: string;
  label: string;
  lessons: ExampleLessons;
  parts: readonly ExamPart[];
};

type MoreExams = readonly [ExampleExam, ExampleExam];

/** The country's own exam (its example set's) comes first; these are two more people there study for. */
const FIRST: Readonly<Record<SupportedLocale, Pick<ExampleExam, "label" | "parts">>> = {
  de: { label: "Abitur", parts: ["essay", "math"] },
  en: { label: "SAT", parts: ["math", "reading"] },
  es: { label: "EXANI-II", parts: ["math", "reading"] },
  fr: { label: "Bac", parts: ["essay", "math"] },
  it: { label: "Maturità", parts: ["essay", "math"] },
  ja: { label: "共通テスト", parts: ["math", "reading"] },
  ko: { label: "수능", parts: ["math", "reading"] },
  pl: { label: "Matura", parts: ["essay", "math"] },
  pt: { label: "Concurso do INSS", parts: ["reading"] },
  tr: { label: "YKS", parts: ["math", "reading"] },
};

const MORE: Readonly<Record<SupportedLocale, MoreExams>> = {
  de: [
    {
      goal: "beim TOEFL gut abschneiden",
      id: "toefl",
      label: "TOEFL",
      lessons: {
        next: "Speaking",
        title: "Writing im TOEFL",
        titles: ["Die Aufgabe richtig lesen", "Gedanken ordnen", "Überleitungen, die zählen"],
      },
      parts: ["essay", "speaking", "reading"],
    },
    {
      goal: "die IHK-Abschlussprüfung bestehen",
      id: "ihk",
      label: "IHK-Prüfung",
      lessons: {
        next: "Personalwirtschaft",
        title: "Kaufmännische Steuerung",
        titles: ["Kosten und Leistungen", "Der Deckungsbeitrag", "Der Break-even-Punkt"],
      },
      parts: ["reading", "math"],
    },
  ],
  en: [
    {
      goal: "pass AP U.S. History",
      id: "apush",
      label: "AP U.S. History",
      lessons: {
        next: "Writing a DBQ",
        title: "The road to revolution",
        titles: ["The French and Indian War", "Taxes without a vote", "The Boston Tea Party"],
      },
      parts: ["essay", "reading"],
    },
    {
      goal: "pass the bar exam",
      id: "bar",
      label: "The bar exam",
      lessons: {
        next: "Torts",
        title: "Contracts",
        titles: ["Offer and acceptance", "Consideration", "When a contract can't be enforced"],
      },
      parts: ["essay", "reading"],
    },
  ],
  es: [
    {
      goal: "sacar buena nota en el TOEFL",
      id: "toefl",
      label: "TOEFL",
      lessons: {
        next: "Speaking",
        title: "Writing del TOEFL",
        titles: ["Cómo leer la consigna", "Ordenar tus ideas", "Conectores que suman puntos"],
      },
      parts: ["essay", "speaking", "reading"],
    },
    {
      goal: "aprobar las oposiciones a maestro",
      id: "oposiciones",
      label: "Oposiciones",
      lessons: {
        next: "Legislación educativa",
        title: "La Constitución española",
        titles: ["El Título Preliminar", "Derechos y libertades", "La Corona"],
      },
      parts: ["essay", "reading"],
    },
  ],
  fr: [
    {
      goal: "réussir le concours d'attaché territorial",
      id: "concours",
      label: "Concours",
      lessons: {
        next: "Droit public",
        title: "La note de synthèse",
        titles: ["Trier les documents", "Construire un plan", "Rédiger l'introduction"],
      },
      parts: ["essay", "reading"],
    },
    {
      goal: "réussir le TOEIC",
      id: "toeic",
      label: "TOEIC",
      lessons: {
        next: "Compréhension orale",
        title: "Compréhension écrite",
        titles: ["Lire vite une annonce", "Les mots qui piègent", "Gérer son temps"],
      },
      parts: ["reading"],
    },
  ],
  it: [
    {
      goal: "superare il test di medicina",
      id: "medicina",
      label: "Test di medicina",
      lessons: {
        next: "Biologia",
        title: "Chimica",
        titles: ["La mole", "I legami chimici", "Le reazioni redox"],
      },
      parts: ["math", "reading"],
    },
    {
      goal: "vincere un concorso pubblico",
      id: "concorso",
      label: "Concorso pubblico",
      lessons: {
        next: "Diritto costituzionale",
        title: "Diritto amministrativo",
        titles: ["Il procedimento amministrativo", "L'accesso agli atti", "Il silenzio assenso"],
      },
      parts: ["reading"],
    },
  ],
  ja: [
    {
      goal: "英検2級に合格する",
      id: "eiken",
      label: "英検",
      lessons: {
        next: "二次試験の面接",
        title: "ライティング",
        titles: ["問題文の読み方", "意見と理由の組み立て", "使えるつなぎの言葉"],
      },
      parts: ["essay", "speaking", "reading"],
    },
    {
      goal: "TOEICで800点を取る",
      id: "toeic",
      label: "TOEIC",
      lessons: {
        next: "Part 7 長文読解",
        title: "Part 5 文法問題",
        titles: ["品詞を見分ける", "時制の決め手", "前置詞と接続詞"],
      },
      parts: ["reading"],
    },
  ],
  ko: [
    {
      goal: "9급 공무원 시험에 합격하기",
      id: "civil-service",
      label: "공무원 시험",
      lessons: {
        next: "한국사",
        title: "국어 문법",
        titles: ["음운의 변동", "품사의 구분", "문장 성분"],
      },
      parts: ["reading"],
    },
    {
      goal: "토플 고득점 받기",
      id: "toefl",
      label: "TOEFL",
      lessons: {
        next: "Speaking",
        title: "Writing",
        titles: ["문제를 정확히 읽기", "생각 정리하기", "점수를 올리는 연결어"],
      },
      parts: ["essay", "speaking", "reading"],
    },
  ],
  pl: [
    {
      goal: "zdać egzamin ósmoklasisty",
      id: "eighth-grade",
      label: "Egzamin ósmoklasisty",
      lessons: {
        next: "Lektury",
        title: "Rozprawka",
        titles: ["Teza i argumenty", "Jak zacząć rozprawkę", "Zakończenie, które domyka"],
      },
      parts: ["essay", "math"],
    },
    {
      goal: "zdać IELTS",
      id: "ielts",
      label: "IELTS",
      lessons: {
        next: "Speaking",
        title: "Writing Task 2",
        titles: ["Jak czytać polecenie", "Plan wypracowania", "Spójniki, które punktują"],
      },
      parts: ["essay", "speaking", "reading"],
    },
  ],
  pt: [
    {
      goal: "fazer uma boa redação no Enem",
      id: "enem",
      label: "Enem",
      lessons: {
        next: "Repertório sociocultural",
        title: "Redação do Enem",
        titles: ["As cinco competências", "Como montar a tese", "A proposta de intervenção"],
      },
      parts: ["essay", "math", "reading"],
    },
    {
      goal: "passar na OAB",
      id: "oab",
      label: "OAB",
      lessons: {
        next: "Ética profissional",
        title: "Direito Constitucional",
        titles: [
          "Direitos fundamentais",
          "Controle de constitucionalidade",
          "Remédios constitucionais",
        ],
      },
      parts: ["essay", "reading"],
    },
  ],
  tr: [
    {
      goal: "KPSS'ye hazırlanmak",
      id: "kpss",
      label: "KPSS",
      lessons: { next: "Tarih", title: "Anayasa", titles: ["Temel haklar", "Yasama", "Yürütme"] },
      parts: ["reading"],
    },
    {
      goal: "IELTS'te iyi puan almak",
      id: "ielts",
      label: "IELTS",
      lessons: {
        next: "Speaking",
        title: "Writing Task 2",
        titles: ["Soruyu doğru okumak", "Fikirleri düzenlemek", "Puan getiren bağlaçlar"],
      },
      parts: ["essay", "speaking", "reading"],
    },
  ],
};

/** The page's three example exams, the country's own first; `goal` is its goal as the page writes it. */
export function getExampleExams({
  firstGoal,
  locale,
}: {
  firstGoal: string;
  locale: SupportedLocale;
}): readonly [ExampleExam, ExampleExam, ExampleExam] {
  const { exam } = getLocaleExampleSet(locale);

  return [
    { ...FIRST[locale], goal: firstGoal, id: "first", lessons: exam.lessons },
    ...MORE[locale],
  ];
}

/**
 * An exam that has `part`, so a page selling essay feedback never shows an exam without an essay.
 * The country's own exam when it has the part, else the first other one that does.
 */
export function getExampleExam({
  firstGoal,
  locale,
  part,
}: {
  firstGoal: string;
  locale: SupportedLocale;
  part: ExamPart;
}): ExampleExam {
  const exams = getExampleExams({ firstGoal, locale });
  return exams.find((exam) => exam.parts.includes(part)) ?? exams[0];
}
