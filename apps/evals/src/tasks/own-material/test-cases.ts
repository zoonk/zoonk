import { type TestCase } from "@/lib/types";

export type OwnMaterialInput = { goal: string };
export type OwnMaterialExpected = { ownMaterial: boolean };

type OwnMaterialCase = TestCase<OwnMaterialExpected, OwnMaterialInput>;

function goalCase({
  goal,
  id,
  language,
  ownMaterial,
}: {
  goal: string;
  id: string;
  language: string;
  ownMaterial: boolean;
}): OwnMaterialCase {
  return {
    expected: { ownMaterial },
    id: `${language}-${ownMaterial ? "own" : "none"}-${id}`,
    language,
    userInput: { goal },
  };
}

const has = (language: string, id: string, goal: string) =>
  goalCase({ goal, id, language, ownMaterial: true });

const none = (language: string, id: string, goal: string) =>
  goalCase({ goal, id, language, ownMaterial: false });

export const TEST_CASES: OwnMaterialCase[] = [
  has("pl", "notes-first-year-course", "Ogarnąć moje notatki z podstaw chemii organicznej"),
  has("pl", "slides-from-lectures", "Nauczyć się ze slajdów z wykładów z mikroekonomii"),
  has("en", "get-through-my-notes", "Finally get on top of my notes for intro to sociology"),
  has("en", "notes-no-subject", "help me study my notes"),
  has("en", "teachers-handout", "learn the handout our teacher gave us about the water cycle"),
  has("en", "textbook-chapters", "I have to know chapters 4 to 6 of my anatomy textbook"),
  has("en", "slides-and-a-test", "biology quiz on Friday, I've got the slides from class"),
  has(
    "en",
    "a-pdf-they-have",
    "I have a 60 page PDF on supply chains I need to understand for work",
  ),
  has("en", "messy-typing", "undrstand my lecture nots on thermodynamics"),
  has("en", "study-guide", "memorize everything in the study guide my professor posted"),
  has("en", "exam-from-notes", "pass my geology final, everything on it is in my notes"),
  has("en", "language-textbook", "work through the Italian textbook I bought"),
  has("pt", "caderno", "entender o que está no meu caderno de física"),
  has("pt", "apostila-do-curso", "estudar a apostila do meu curso de eletricista"),
  has("pt", "slides-da-faculdade", "revisar os slides da faculdade de microbiologia"),
  has("pt", "resumos-sem-assunto", "quero estudar pelos meus resumos"),
  has("pt", "livro-da-disciplina", "aprender com o livro que o professor de cálculo passou"),
  has("es", "apuntes", "Repasar mis apuntes de historia del arte"),
  has("es", "temario", "tengo el temario de la asignatura de estadística y quiero prepararlo"),
  has("fr", "polycopie", "comprendre le polycopié de mon cours d’analyse"),
  has("fr", "fiches", "Réviser mes fiches de pharmacologie"),
  has("de", "skript", "Das Skript meiner Vorlesung in Statik endlich verstehen"),
  has("it", "appunti", "studiare i miei appunti di filosofia moderna"),
  has("ja", "class-slides", "授業のスライドで統計学を復習したい"),
  has("ko", "written-notes", "제가 필기한 생물 노트로 공부하고 싶어요"),
  has("ru", "lecture-notes", "Разобраться в своих конспектах по биохимии"),

  none("pl", "take-better-notes", "Nauczyć się robić lepsze notatki"),
  none("pl", "subject-alone", "Podstawy chemii organicznej"),
  none("en", "take-better-notes", "take better notes in meetings"),
  none("en", "write-a-book", "write a book about my grandmother"),
  none("en", "make-slides", "make slides that don't put people to sleep"),
  none("en", "a-notes-app", "use Notion to organize my notes"),
  none("en", "digitize-notes", "scan my old notebooks and keep them searchable"),
  none("en", "translate-a-book", "translate my novel into Spanish"),
  none("en", "music-notes", "read the notes on a piano score"),
  none("en", "a-novel", "understand Moby-Dick before my book club"),
  none("en", "a-named-title", "learn the ideas in Thinking, Fast and Slow"),
  none("en", "asks-for-a-book", "recommend me a good book to learn SQL"),
  none("en", "asks-for-notes", "give me notes on photosynthesis"),
  none("en", "bookkeeping", "learn bookkeeping for my shop"),
  none("en", "class-alone", "keep up with my organic chemistry class"),
  none("en", "a-test-alone", "math test on fractions next Tuesday"),
  none("en", "a-teacher-makes-handouts", "make handouts for my 5th grade science class"),
  none("en", "release-notes", "write clear release notes for our app"),
  none("pt", "anotar-melhor", "aprender a fazer anotações melhores na aula"),
  none("pt", "vender-apostila", "vender minha apostila de crochê pela internet"),
  none("pt", "escrever-livro", "escrever e publicar meu primeiro livro"),
  none("pt", "notas-boas", "tirar notas boas em matemática"),
  none("pt", "concurso", "passar no concurso do INSS"),
  none("pt", "nota-fiscal", "emitir nota fiscal do meu negócio"),
  none("pt", "slides-de-vendas", "montar slides de vendas no PowerPoint"),
  none("es", "tomar-apuntes", "aprender a tomar apuntes con el método Cornell"),
  none("es", "ordenar-apuntes", "organizar mis apuntes en Obsidian"),
  none("es", "libro-publicado", "entender Don Quijote de la Mancha"),
  none("fr", "prendre-des-notes", "Prendre des notes plus vite en réunion"),
  none("fr", "bonnes-notes", "avoir de bonnes notes en maths"),
  none("de", "buch-schreiben", "Ein Kinderbuch schreiben"),
  none("de", "noten-lesen", "Noten lesen lernen"),
  none("it", "libri-contabili", "tenere i libri contabili della mia attività"),
  none("ja", "note-taking", "ノートの取り方がうまくなりたい"),
  none("ko", "note-taking", "노트 필기 잘하는 법 배우기"),
  none("ru", "take-notes", "Научиться конспектировать быстрее"),
];
