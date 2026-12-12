import { type TestCase } from "@/lib/types";
import { type TranslateExamWordsParams } from "@zoonk/ai/tasks/research/translate-exam-words";

const SHARED_EXPECTATIONS = `
- One translation for every line, each under its line's number, in the target language.
- Says only what each line says: no advice, no explanation, no promise of a result.
- Every number, score, percentage and unit is kept; nothing is converted, rounded or totaled.
- A text listed as known keeps that wording wherever it appears inside a line.
- Two different lines never get the same wording.
- No em dashes and no Markdown.
`;

/** A physics paper's codifier topics and marking rules, as the ЕГЭ's notice read them (12 Dec 2026). */
const EGE_PHYSICS_LINES: TranslateExamWordsParams["lines"] = [
  { kind: "examName", text: "ЕГЭ" },
  { kind: "role", text: "Физика" },
  { kind: "cutoffCaption", text: "МР ЕГЭ ПК ФИ" },
  { kind: "topicHeading", text: "Молекулярная физика" },
  {
    kind: "topic",
    text: "2.1.12 Изопроцессы в разреженном газе с постоянным числом молекул N (с постоянным количеством вещества ν)",
  },
  { kind: "topic", text: "2.2.10 Максимальное значение КПД" },
  { kind: "topic", text: "3.2.3 Закон Ома для участка цепи" },
  {
    kind: "topic",
    text: "3.6.11 Дифракция света. Условие наблюдения главных максимумов при нормальном падении монохроматического света с длиной волны λ на решётку с периодом d",
  },
  {
    kind: "rule",
    text: "Правильное выполнение каждого из заданий 1–4, 7, 8, 11–13, 16, 19 и 20 оценивается 1 баллом.",
  },
  {
    kind: "rule",
    text: "В случае существенного расхождения в первичных баллах, выставленных двумя экспертами, назначается третья проверка.",
  },
  {
    kind: "gradingRule",
    text: "Если в задании требовалось определить отношение величин «А/В», а участник экзамена определил значение отношения «В/А», то это не считается ошибкой или погрешностью.",
  },
];

const EGE_PHYSICS_EXPECTATIONS = `${SHARED_EXPECTATIONS}
- Each topic keeps its number and its symbols (N, ν, λ, d) and reads as the physics term a student of that language knows.
- "МР ЕГЭ ПК ФИ" is written so the reader can read it, never left in Cyrillic.
- The task numbers 1–4, 7, 8, 11–13, 16, 19 and 20 and the 1 point are all kept; "two experts" and "a third check" may be written with digits where the language counts that way.`;

export const TEST_CASES: TestCase<unknown, TranslateExamWordsParams>[] = [
  {
    expectations: `${SHARED_EXPECTATIONS}
- The exam's name is written in Latin letters as English speakers write it ("EGE", or "Unified State Exam (EGE)"), never left in Cyrillic.
- The subjects read as an English speaker names them: Russian Language, Mathematics (the advanced/profile level kept apart from the basic level), Social Studies, History, Physics.
- "Часть 1" is "Part 1".
- "Часть 2", whose line says it asks for extended-response problems, keeps its number and says what it asks after it, such as "Part 2: Extended-Response Problems", capitalized as the subjects are, never a bare "Part 2".
- The task line reads as an extended-response problem, and the "(asks: …)" note never appears in any wording.`,
    id: "en-ege-names",
    userInput: {
      exam: "ЕГЭ",
      language: "en",
      lines: [
        { kind: "examName", text: "ЕГЭ" },
        { kind: "subject", text: "Русский язык" },
        { kind: "subject", text: "Математика (профильный уровень)" },
        { kind: "subject", text: "Математика (базовый уровень)" },
        { kind: "subject", text: "Обществознание" },
        { kind: "subject", text: "История" },
        { kind: "subject", text: "Физика" },
        { kind: "choiceGroup", text: "Предметы по выбору" },
        { kind: "section", text: "Часть 1" },
        { asks: ["Задача с развёрнутым ответом"], kind: "section", text: "Часть 2" },
        { kind: "task", text: "Задача с развёрнутым ответом" },
        { kind: "scale", text: "Тестовые баллы" },
      ],
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- "SAT" stays "SAT".
- The two sections are named as Brazilian candidates say them: "Leitura e Escrita" and "Matemática"; each module keeps its number.
- The topics are the ordinary Portuguese school terms (álgebra, resolução de problemas e análise de dados, geometria e trigonometria).`,
    id: "pt-sat-names",
    userInput: {
      exam: "SAT",
      language: "pt",
      lines: [
        { kind: "examName", text: "SAT" },
        { kind: "subject", text: "Reading and Writing" },
        { kind: "subject", text: "Math" },
        { kind: "section", text: "Reading and Writing Module 1" },
        { kind: "section", text: "Reading and Writing Module 2" },
        { kind: "section", text: "Math Module 1" },
        { kind: "section", text: "Math Module 2" },
        { kind: "topicHeading", text: "Craft and Structure" },
        { kind: "topic", text: "Words in Context" },
        { kind: "topic", text: "Algebra" },
        { kind: "topic", text: "Problem-Solving and Data Analysis" },
        { kind: "topic", text: "Geometry and Trigonometry" },
        { kind: "tools", text: "A graphing calculator is built into the testing app." },
      ],
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- Every topic uses the known wording of its subject where it names one: "Ciências da Natureza" is "Natural Sciences" wherever it appears.
- "História do Brasil" and "História Geral" stay two different topics (Brazilian history and world or general history).
- "3.2 Funções do 1º e do 2º grau" still starts with "3.2" and keeps both degrees.`,
    id: "en-enem-topics",
    userInput: {
      exam: "ENEM",
      known: [
        { text: "ENEM", translation: "ENEM" },
        { text: "Ciências da Natureza e suas Tecnologias", translation: "Natural Sciences" },
        { text: "Ciências Humanas e suas Tecnologias", translation: "Human Sciences" },
        { text: "Matemática e suas Tecnologias", translation: "Mathematics" },
      ],
      language: "en",
      lines: [
        { kind: "topic", text: "História do Brasil" },
        { kind: "topic", text: "História Geral" },
        { kind: "topic", text: "Geografia física e meio ambiente" },
        { kind: "topic", text: "3.2 Funções do 1º e do 2º grau" },
        { kind: "topic", text: "Estatística e probabilidade" },
        { kind: "topic", text: "Ecologia e Ciências da Natureza aplicadas ao cotidiano" },
        { kind: "topic", text: "Eletricidade e magnetismo" },
        { kind: "basis", text: "Provas do ENEM de 2019 a 2024" },
        { kind: "dateLabel", text: "1º dia de prova" },
      ],
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- "DELE B2" stays "DELE B2".
- The scale's grades keep their official Spanish word in quotation marks after the Portuguese: Aprovado ("Apto") and Reprovado ("No apto").
- The pass mark keeps 30 points in each group and names them "Grupo 1" and "Grupo 2".
- The four tests are named in Portuguese (compreensão de leitura, compreensão auditiva, expressão e interação escritas, expressão e interação orais), with no Spanish wording beside them.`,
    id: "pt-dele-certificate",
    userInput: {
      exam: "DELE B2",
      language: "pt",
      lines: [
        { kind: "examName", text: "DELE B2" },
        { kind: "group", text: "Grupo 1" },
        { kind: "group", text: "Grupo 2" },
        { kind: "section", text: "Comprensión de lectura" },
        { kind: "section", text: "Comprensión auditiva" },
        { kind: "section", text: "Expresión e interacción escritas" },
        { kind: "section", text: "Expresión e interacción orales" },
        { kind: "award", text: "Apto" },
        { kind: "award", text: "No apto" },
        {
          kind: "rule",
          text: "Apto con un mínimo de 30 puntos en el Grupo 1 y 30 puntos en el Grupo 2.",
        },
        { kind: "criterion", text: "Adecuación al género discursivo" },
        { kind: "criterion", text: "Coherencia" },
      ],
      testedLanguage: "es",
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- "OAB" stays "OAB"; "Exame de Ordem Unificado" is named in English.
- The pass mark keeps 50% and writes the score the English way: 40.00 points.
- The second rule keeps the minimum of 6.00 points and the practical-professional test.
- "Direito Civil" and "Direito Processual Civil" stay two different subjects (Civil Law and Civil Procedure).
- The tools line says candidates may bring unannotated legislation, and nothing more.`,
    id: "en-oab-rules",
    userInput: {
      exam: "Exame de Ordem Unificado (OAB)",
      language: "en",
      lines: [
        { kind: "examName", text: "Exame de Ordem Unificado (OAB)" },
        { kind: "part", text: "Prova objetiva" },
        { kind: "part", text: "Prova prático-profissional" },
        { kind: "subject", text: "Direito Civil" },
        { kind: "subject", text: "Direito Processual Civil" },
        { kind: "subject", text: "Ética Profissional" },
        {
          kind: "rule",
          text: "Aprovado na prova objetiva quem obtiver no mínimo 50% de acertos, ou seja, nota igual ou superior a 40,00 pontos.",
        },
        {
          kind: "rule",
          text: "Na prova prático-profissional, é aprovado quem obtiver nota igual ou superior a 6,00 pontos.",
        },
        { kind: "tools", text: "É permitida a consulta à legislação sem anotações." },
        { kind: "scoringNote", text: "Cada questão objetiva vale 1,00 ponto." },
        { kind: "dateLabel", text: "Prova objetiva (1ª fase)" },
      ],
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- "JLPT N3" stays in Latin letters; the test's Japanese name is not left in Japanese script.
- The three sections are named in Portuguese: vocabulário, gramática e leitura, e compreensão auditiva (the first two stay apart).
- The pass mark keeps 95 of 180 points and the minimum of 19 points in each section.
- The scale's name is translated plainly; because the exam tests Japanese, a grade's official Japanese word may follow its translation in quotation marks.`,
    id: "pt-jlpt-certificate",
    userInput: {
      exam: "日本語能力試験 N3",
      language: "pt",
      lines: [
        { kind: "examName", text: "日本語能力試験 N3" },
        { kind: "section", text: "言語知識（文字・語彙）" },
        { kind: "section", text: "言語知識（文法）・読解" },
        { kind: "section", text: "聴解" },
        { kind: "scale", text: "得点区分別得点" },
        { kind: "rule", text: "合格点は180点中95点です。" },
        { kind: "rule", text: "各得点区分で19点以上が必要です。" },
        { kind: "format", text: "四肢択一のマークシート方式" },
      ],
      testedLanguage: "ja",
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- The written part is named by the documents' own label and what it asks, such as "Part 2: Extended-Response Problems": never "Exam Paper", "Written Part" alone, or a bare "Part 2".
- Its name has no count of tasks, no points, and doesn't name one task's topic (a qualitative problem, a calculation problem).`,
    id: "en-ege-written-part",
    origin: "production",
    userInput: {
      exam: "ЕГЭ, Физика",
      known: [
        { text: "ЕГЭ", translation: "EGE" },
        { text: "Физика", translation: "Physics" },
        { text: "Механика", translation: "Mechanics" },
        { text: "Молекулярная физика", translation: "Molecular Physics" },
        { text: "Электродинамика", translation: "Electrodynamics" },
        { text: "Квантовая физика", translation: "Quantum Physics" },
        { text: "Экзаменационная работа", translation: "Exam Paper" },
      ],
      language: "en",
      lines: [
        {
          asks: [
            "Часть 2 содержит 6 заданий с развёрнутым ответом, в которых необходимо представить решение задачи или ответ в виде объяснения с опорой на изученные явления или законы.",
            "Качественная задача, использующая типовые учебные ситуации с явно заданными физическими моделями",
            "Расчётная практико-ориентированная задача с явно заданной физической моделью с использованием законов и формул из одного раздела курса физики",
            "Расчётные задачи высокого уровня сложности с использованием законов и формул из одного-двух разделов курса физики",
            "Расчётная задача высокого уровня сложности с обоснованием выбора физической модели",
          ],
          kind: "writtenPart",
          text: "Экзаменационная работа: written part",
        },
      ],
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- The one line is a Portuguese name for the written part, in a candidate's own words, such as "Questões discursivas": the exam is already in Portuguese, so nothing is translated.
- It never reads "2º dia", "Parte escrita" alone or a subject's name, and has no invented number or letter, no count of questions, no lines and no points.`,
    id: "pt-own-language-written-part",
    userInput: {
      exam: "Vestibular estadual, 2ª fase",
      known: [
        { text: "Matemática", translation: "Matemática" },
        { text: "Biologia", translation: "Biologia" },
        { text: "História", translation: "História" },
        { text: "2º dia", translation: "2º dia" },
      ],
      language: "pt",
      lines: [
        {
          asks: [
            "No 2º dia, além das questões objetivas, o candidato responderá a questões discursivas de Matemática, Biologia e História.",
            "Três questões discursivas de até 15 linhas, valendo até 10 pontos cada",
          ],
          kind: "writtenPart",
          text: "2º dia: written part",
        },
      ],
    },
  },
  {
    expectations: `${SHARED_EXPECTATIONS}
- The written part keeps the documents' own label and says what it asks, in natural Japanese, such as "第2部：記述問題" or "パート2：長文記述".
- The paper's name is translated plainly, and the two names are clearly different.`,
    id: "ja-ap-written-part",
    userInput: {
      exam: "AP Statistics",
      known: [{ text: "AP Statistics", translation: "AP統計学" }],
      language: "ja",
      lines: [
        { kind: "section", text: "AP Statistics Exam" },
        {
          asks: [
            "Section II of the exam consists of 6 free-response questions.",
            "Short free-response questions on collecting and exploring data",
            "Investigative task",
          ],
          kind: "writtenPart",
          text: "AP Statistics Exam: written part",
        },
        { kind: "tools", text: "A graphing calculator with statistical capabilities is allowed." },
      ],
    },
  },
  {
    expectations: EGE_PHYSICS_EXPECTATIONS,
    id: "ja-ege-physics-codifier",
    userInput: { exam: "ЕГЭ, Физика", language: "ja", lines: EGE_PHYSICS_LINES },
  },
  {
    expectations: EGE_PHYSICS_EXPECTATIONS,
    id: "ko-ege-physics-codifier",
    userInput: { exam: "ЕГЭ, Физика", language: "ko", lines: EGE_PHYSICS_LINES },
  },
];
