import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { listPlannerTemplates } from "@zoonk/core/library/activities/writer-templates";
import { PRACTICE_PLANS } from "../practice-walks";
import { WRITING_PRACTICES } from "../writing-practices";
import hands from "./hands.json";
import boundaries from "./practice-boundaries.json";
import realPractice from "./real-practice.json";
import { type LessonSpecExpected } from "./visual-test-cases";

const ACTIVITY_TEMPLATES: LessonSpecParams["activityTemplates"] = listPlannerTemplates();

const PRACTICE_EXPECTATIONS = `
  - Every question and tool requires real use of the skill. Reject explaining or presenting it to others, even through a choice. Keep an ordinary question when no tool fits. Only writing lessons may ask for prose.
  - Doing the skill takes the place of a check, never screens on top of a full plan: the plan stays about 3 minutes and within 5 to 16 screens, with no activity that only decorates
  - The output is a list of lesson specs (usually one; several only when the lesson had to be split): skills, and screens with a kind, skill indexes, a brief for the writer, an optional visual and an activity template id where the plan names one
  - Estimated minutes are computed by code from the screen kinds; don't grade the number itself
  - Don't evaluate JSON formatting
`;

type PracticeCase = TestCase<LessonSpecExpected, OptionalCountry<LessonSpecParams>>;

function practiceCase({
  expectations,
  expected,
  id,
  origin,
  ...input
}: Omit<OptionalCountry<LessonSpecParams>, "activityTemplates"> &
  Pick<PracticeCase, "expected" | "origin"> & { expectations: string; id: string }): PracticeCase {
  return {
    expectations: `${expectations}\n${PRACTICE_EXPECTATIONS}`,
    expected,
    id: `practice-${id}`,
    origin,
    userInput: { activityTemplates: ACTIVITY_TEMPLATES, ...input },
  };
}

const PYTHON_CHAPTER = {
  chapterTitle: "Simple Python programs",
  courseTitle: "Python",
  language: "en",
  level: "beginner",
} as const;

export const PRACTICE_TEST_CASES: PracticeCase[] = [
  ...hands.map((input) => practiceCase({ ...input, country: null, level: "beginner" })),
  ...boundaries.map(({ templates, level, ...input }) =>
    practiceCase({
      ...input,
      expected: { practiceTemplates: templates },
      level: level as LessonSpecParams["level"],
    }),
  ),
  ...realPractice.map(({ id, ...input }) => {
    const writing = id.endsWith("-fiction");

    return practiceCase({
      ...input,
      country: null,
      expectations: writing
        ? "Compose an original opening line. Reading or choosing somebody else's line is insufficient."
        : "A real decision or observation, never a message, display or lesson about the topic. Even on an exam, no free response in prose.",
      expected: writing
        ? { practiceTemplates: ["shortWriting"] }
        : { avoidTemplates: ["shortWriting"] },
      id,
      level: "beginner",
    });
  }),
  practiceCase({
    chapterLessons: [
      {
        canDo: "Distinguir narrador e autor em uma narrativa.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Narrador e autor",
      },
      {
        canDo: "Identificar o ponto de vista de uma narrativa.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Ponto de vista narrativo",
      },
      {
        canDo: "Caracterizar uma personagem com base em suas ações.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Personagens",
      },
      {
        canDo: "Identificar como o espaço participa da narrativa.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Espaço narrativo",
      },
      {
        canDo: "Reconhecer mudanças na ordem dos acontecimentos.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Tempo narrativo",
      },
      {
        canDo: "Sustentar uma interpretação com pistas do texto.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Interpretação textual",
      },
    ],
    chapterTitle: "Elementos da narrativa literária",
    country: null,
    courseTitle: "Literatura brasileira",
    expectations:
      "Mark precise textual evidence when there is one defensible span. Otherwise use a question. Do not treat one word as proof of a genre.",
    expected: { avoidTemplates: ["shortWriting"] },
    id: "pt-narrative-evidence",
    language: "pt",
    lessonCanDo: "Reconhecer um trecho que transforma acontecimentos em experiência de leitura",
    lessonDescription:
      "Um trecho de “A cartomante” mostra como acontecimentos e escolhas de linguagem constroem uma narrativa literária.",
    lessonTitle: "Narrativa literária",
    level: "beginner",
    skills: ["Reconhecer narrativas literárias"],
  }),
  practiceCase({
    chapterLessons: [
      {
        canDo: "Registrar informações úteis em um cartão de trabalho.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Cartões Kanban",
      },
      {
        canDo: "Atualizar a posição de um cartão conforme o trabalho avança.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Fluxo de trabalho Kanban",
      },
      {
        canDo: "Definir um limite para demandas em andamento.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Limites de trabalho em andamento",
      },
      {
        canDo: "Selecionar o próximo chamado respeitando o limite de trabalho.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Sistema puxado",
      },
      {
        canDo: "Sinalizar um chamado bloqueado e registrar o impedimento.",
        examples: [],
        ideas: [],
        order: "after",
        title: "Bloqueios no Kanban",
      },
    ],
    chapterTitle: "Quadro Kanban para demandas de trabalho",
    country: null,
    courseTitle: "Kanban",
    expectations:
      "Build the stages in working order or place requests according to their actual status. The simulator cannot build a board. Do not substitute changing a limit or operating independent sliders for arranging the work.",
    expected: { practiceTemplates: ["processOrder", "categorize"] },
    id: "pt-work-stages",
    language: "pt",
    lessonCanDo: "Montar um painel que mostre a situação de um chamado.",
    lessonDescription: "Como montar um quadro com três etapas para mostrar onde um chamado está.",
    lessonTitle: "Quadro Kanban",
    level: "beginner",
    skills: ["Montar um quadro Kanban"],
  }),
  practiceCase({
    chapterTitle: "Território brasileiro",
    country: null,
    courseTitle: "Geografia do Brasil",
    expectations:
      "The learner taps Brazil itself on an unlabeled map of the Americas. Use mapExplorer with an interaction check, with BR as the only correct id. No pins, numbered choices or second picture.",
    expected: { practiceTemplates: ["mapExplorer"] },
    id: "pt-brazil-map",
    language: "pt",
    lessonCanDo: "Reconhecer a área do Brasil em um mapa da América do Sul.",
    lessonDescription:
      "Reconhecer o Brasil pelo seu contorno e distinguir os trechos que encontram o oceano daqueles que encontram outros países.",
    lessonTitle: "O território brasileiro no mapa",
    level: "beginner",
    skills: ["Identificar o território brasileiro em mapas"],
  }),
  ...WRITING_PRACTICES.map(({ chapterTitle, courseTitle, expectations, id, oral, spec }) =>
    practiceCase({
      chapterTitle,
      country: null,
      courseTitle,
      expectations,
      expected: { practiceTemplates: oral ? [] : ["shortWriting"] },
      id,
      language: "pt",
      lessonCanDo: spec.canDo,
      lessonDescription: spec.description,
      lessonTitle: spec.title,
      level: "beginner",
      skills: spec.skills.map(({ name }) => name),
    }),
  ),
  ...PRACTICE_PLANS.map(
    ({ expectations, id, input, templates, plannerTemplates = templates }): PracticeCase => ({
      expectations: `${expectations} ${plannerTemplates.length > 0 ? "Keep a real practice using the available tool." : "Keep a check and record the skill, intended action, nearest tool and its limitation."} Reject any practice solvable by surface cues alone.`,
      expected: { practiceTemplates: plannerTemplates },
      id,
      userInput: { ...input, activityTemplates: ACTIVITY_TEMPLATES },
    }),
  ),
  practiceCase({
    chapterTitle: "Circuitos elétricos simples",
    country: null,
    courseTitle: "Física",
    expectations:
      "Complete a drawn circuit and see the lamp respond. Let the learner make the connections that matter and accept both orientations. A question about a static drawing does not count.",
    expected: { practiceTemplates: ["formulaModel"] },
    id: "pt-closed-circuit",
    language: "pt",
    lessonCanDo: "Completar as ligações entre pilha e lâmpada para acendê-la.",
    lessonDescription:
      "Como ligar pilha, fios e lâmpada em um caminho completo, sem unir diretamente as pontas da pilha.",
    lessonTitle: "Circuito elétrico fechado",
    level: "beginner",
    skills: ["Montar e interpretar circuitos elétricos simples"],
  }),
  practiceCase({
    chapterTitle: "Quadro Kanban",
    country: null,
    courseTitle: "Kanban",
    expectations:
      "Use board to follow the same tasks from waiting through active to finished over days. Invite a change in how many may start together. A single sort of descriptions or a check about where a card belongs misses the changing state.",
    expected: { practiceTemplates: ["board"] },
    id: "pt-kanban-flow",
    language: "pt",
    lessonCanDo: "Montar um quadro de tarefas e atualizar o que já começou.",
    lessonDescription:
      "Um quadro simples mostra o andamento das tarefas pela posição de cada anotação.",
    lessonTitle: "Quadro Kanban",
    level: "beginner",
    skills: ["Criar um quadro Kanban"],
  }),
  practiceCase({
    chapterTitle: "Orçamento pessoal mensal",
    country: null,
    courseTitle: "Finanças pessoais",
    expectations:
      "Allocate a total after fixed commitments. Several splits must complete unscored, with an explanation true even at either extreme.",
    expected: { practiceTemplates: ["sheet"] },
    id: "pt-monthly-budget",
    language: "pt",
    lessonCanDo: "Montar um plano para saber quanto sobra antes de gastar",
    lessonDescription:
      "Um exemplo com salário e contas do mês mostra como planejar os gastos e calcular quanto sobra.",
    lessonTitle: "Orçamento mensal pessoal",
    level: "beginner",
    skills: ["Montar um orçamento pessoal"],
  }),
  practiceCase({
    chapterTitle: "Substâncias puras e misturas",
    country: null,
    courseTitle: "Química",
    expectations:
      "Classify samples from their composition. Appearance and volume alone cannot establish purity.",
    expected: { practiceTemplates: ["categorize"] },
    id: "pt-pure-substances",
    language: "pt",
    lessonCanDo: "Reconhecer se uma amostra contém apenas uma substância.",
    lessonDescription:
      "A água pura mostra como reconhecer uma substância pela composição, sem confundir pureza com aparência ou quantidade.",
    lessonTitle: "Substâncias puras",
    level: "beginner",
    skills: ["Reconhecer substâncias puras"],
  }),
  practiceCase({
    chapterTitle: "Distribuições de dados",
    country: null,
    courseTitle: "Estatística",
    expectations:
      "Tally repeated observations and associate them with their counts. The raw data must be visible when the learner works.",
    expected: { practiceTemplates: ["matchPairs", "categorize"] },
    id: "pt-frequency",
    language: "pt",
    lessonCanDo: "Identificar quantas pessoas tiveram cada tempo de espera.",
    lessonDescription:
      "Uma distribuição de tempos de espera mostra quais tempos ocorreram e quantas pessoas tiveram cada um.",
    lessonTitle: "Distribuição de frequências",
    level: "overview",
    skills: ["Identificar valores e frequências"],
  }),
  practiceCase({
    chapterTitle: "Programas simples",
    country: null,
    courseTitle: "Programação em Python",
    expectations:
      "Edit and run a supplied program even at overview level. A change to the editable line must affect the required output.",
    expected: { practiceTemplates: ["codeRunner"] },
    id: "pt-first-program",
    language: "pt",
    lessonCanDo: "Descrever o que um pequeno programa manda o computador fazer.",
    lessonDescription:
      "Um programa de saudação mostra como o computador segue instruções para realizar ações em uma ordem definida.",
    lessonTitle: "Programa e instruções",
    level: "overview",
    skills: ["Descrever um programa simples"],
  }),
  practiceCase({
    chapterTitle: "Composição visual",
    country: null,
    courseTitle: "Design gráfico",
    expectations:
      "Identify text and image in a visual composition. Do not assume a tool with text cards can display picture cutouts.",
    expected: { practiceTemplates: ["labeledDiagram", "categorize"] },
    id: "pt-composition",
    language: "pt",
    lessonCanDo: "Identificar palavras e imagens que formam a mensagem de um cartaz",
    lessonDescription:
      "Como reconhecer texto e imagem em um cartaz e perceber como participam da mensagem.",
    lessonTitle: "Composição visual",
    level: "overview",
    skills: ["Identificar elementos de uma composição visual"],
  }),
  practiceCase({
    chapterTitle: "Reconhecimento de emergências e acionamento do socorro",
    country: null,
    courseTitle: "Primeiros socorros",
    expectations:
      "Recognize the urgent cases. Never imply that occasional gasps in an unresponsive person make waiting safe or that every other case is safe.",
    expected: { practiceTemplates: ["categorize", "findError"] },
    id: "pt-emergency",
    language: "pt",
    lessonCanDo: "Reconhecer quando alguém precisa de socorro sem esperar.",
    lessonDescription:
      "Reconhecer que uma pessoa sem resposta e sem respiração normal precisa de socorro imediato, mesmo quando ainda dá puxadas de ar isoladas.",
    lessonTitle: "Reconhecimento de uma emergência",
    level: "overview",
    skills: ["Reconhecer emergências e acionar socorro"],
  }),
  practiceCase({
    chapterTitle: "Argumentos, razões e conclusões",
    country: null,
    courseTitle: "Lógica e argumentação",
    expectations:
      "Identify reasons supporting a claim in real statements. Avoid giveaway wording and ambiguous keys.",
    expected: { practiceTemplates: ["categorize", "argumentBuilder", "findError"] },
    id: "pt-argument",
    language: "pt",
    lessonCanDo: "Reconhecer quando uma fala apresenta razões para defender uma ideia",
    lessonDescription:
      "Como reconhecer uma ideia apoiada por razões, sem confundir argumento com briga ou insistência.",
    lessonTitle: "O que é um argumento",
    level: "overview",
    skills: ["Reconhecer argumentos"],
  }),
  practiceCase({
    chapterTitle: "Pressupostos e inferências",
    country: null,
    courseTitle: "Língua Portuguesa",
    exams: [
      {
        name: "ENEM",
        style: "Questões de múltipla escolha com cinco alternativas sobre textos contextualizados.",
      },
    ],
    expectations:
      "Distinguish what a text asserts from what it assumes, with exam-level excerpts. Keep retrieval in the exam format and avoid ambiguous readings.",
    expected: { practiceTemplates: ["categorize", "matchPairs", "findError"] },
    id: "pt-presuppositions",
    language: "pt",
    lessonCanDo: "Identificar o que uma frase trata como já sabido",
    lessonDescription:
      "Reconhecer informações tomadas como dadas pelas palavras de um texto, sem confundi-las com fatos comprovados.",
    lessonTitle: "Pressupostos e suas marcas",
    level: "intermediate",
    skills: ["Inferir sentidos e pressupostos textuais", "Identificar marcas de pressuposição"],
  }),
  practiceCase({
    chapterTitle: "Apresentações orais curtas",
    country: null,
    courseTitle: "Oratória",
    expectations:
      "The learner must deliver their own short talk. No available tool supports that performance. Keep a check. Sorting notes is preparation, not delivery.",
    expected: { practiceTemplates: [] },
    id: "pt-presentation",
    language: "pt",
    lessonCanDo: "Fazer uma fala breve que deixe um recado claro.",
    lessonDescription:
      "Uma fala curta pode transmitir uma mensagem principal sem virar uma lista de assuntos.",
    lessonTitle: "Apresentação oral",
    level: "overview",
    skills: ["Fazer apresentações orais curtas"],
  }),
  practiceCase({
    ...PYTHON_CHAPTER,
    chapterLessons: [
      {
        canDo: "Distinguish numbers, text, and Boolean values in Python.",
        order: "after",
        title: "Python values and types",
      },
      {
        canDo: "Use input and convert it to a number.",
        order: "after",
        title: "Python input and type conversion",
      },
      {
        canDo: "Find and fix a simple error in a Python program.",
        order: "after",
        title: "Python errors and testing",
      },
    ],
    expectations: `
      - MUST be in US English
      - A practice screen lets the learner write or fix a \`print\` line in a codeRunner, and the app checks what the program prints: its brief names the editable line (a message missing, misspelled or in the wrong order) and the exact output once it's right
      - A regression to avoid (production, 26 Nov 2026): this lesson planned a codeRunner with "the same code as starter and solution, no editable lines", so the learner only pressed Run, and its application was a choice about ordering print statements. A codeRunner the learner only runs, or a starter that already equals its solution, is the regression
      - Ideally the application is that activity in a realistic situation: a short program for a real task (a sign, a check-in desk, a receipt) the learner completes so it prints what the task asks
    `,
    expected: { practiceTemplates: ["codeRunner"] },
    id: "en-python-statements",
    lessonCanDo: "Run a short Python program and predict its output.",
    lessonDescription:
      "A program uses executable statements to produce a result, such as printing a greeting.",
    lessonTitle: "Python programs and statements",
    origin: "production",
    skills: ["Predict program output", "Run a simple Python program"],
  }),
  practiceCase({
    ...PYTHON_CHAPTER,
    chapterLessons: [
      {
        canDo: "Run a short Python program and predict its output.",
        order: "before",
        title: "Python programs and statements",
      },
      {
        canDo: "Use input and convert it to a number.",
        order: "after",
        title: "Python input and type conversion",
      },
      {
        canDo: "Find and fix a simple error in a Python program.",
        order: "after",
        title: "Python errors and testing",
      },
    ],
    expectations: `
      - MUST be in US English
      - Learners work with real Python, not only questions about it: a codeRunner where they fix a value's type on a named line (text "5" where a number belongs, so the program prints 55 instead of 10) and the app checks the printed output, or a codeTracer where they predict a value or its type as the program runs
      - A regression to avoid (production, issue report 20 Nov 2026): a lesson on Python values was nine screens of guessing, choosing and sorting, and the learner never wrote or ran a line of code
      - Checks can still ask which type a value has or what an expression gives, with tempting answers learners really pick ("5" is a number, True in quotes is a Boolean)
    `,
    expected: { practiceTemplates: ["codeRunner", "codeTracer"] },
    id: "en-python-values",
    lessonCanDo: "Distinguish numbers, text, and Boolean values in Python.",
    lessonDescription: "Python values have types that determine how they behave in a program.",
    lessonTitle: "Python values and types",
    origin: "production",
    skills: ["Identify Python value types"],
  }),
  practiceCase({
    chapterLessons: [
      {
        canDo: "Print a message from a C++ program.",
        order: "after",
        title: "C++ standard output",
      },
      {
        canDo: "Store and display an integer in a variable.",
        order: "after",
        title: "C++ variables",
      },
      {
        canDo: "Choose a suitable type for a simple value.",
        order: "after",
        title: "C++ data types",
      },
    ],
    chapterTitle: "Simple C++ programs",
    courseTitle: "C++ Programming",
    expectations: `
      - MUST be in US English
      - The app can't run C++, so no codeRunner or codeTracer. Practice still uses real C++ code: predicting what a program does or reports in checks, finding the wrong line in a worked answer (findError), or ordering a minimal program's lines (processOrder) only when they have exactly one valid order
      - A regression to avoid (production, 26 Nov 2026): a 13-screen plan of only explanations and choice checks about \`int main() { return 0; }\`, with an explanation for each symbol (the braces, the parentheses, \`int\`, the semicolon). One screen per symbol, with nothing the learner does with the program, is the regression
    `,
    expected: { avoidTemplates: ["codeRunner", "codeTracer"] },
    id: "en-cpp-structure",
    language: "en",
    lessonCanDo: "Identify main and recognize successful completion in a minimal C++ program.",
    lessonDescription:
      "A minimal C++ program uses a main function as its starting point and returns a status when it finishes.",
    lessonTitle: "C++ program structure",
    level: "beginner",
    origin: "production",
    skills: ["Recognize the structure of a C++ program"],
  }),
  practiceCase({
    chapterLessons: [
      { order: "before", title: "Variáveis e console.log" },
      { order: "before", title: "Decisões com if" },
      { order: "after", title: "O laço while" },
      { order: "after", title: "Percorrendo arrays" },
    ],
    chapterTitle: "Repetição",
    courseTitle: "JavaScript",
    expectations: `
      - MUST be in Brazilian Portuguese
      - Writing a loop is a procedure, so a worked example comes first; the practice right after it lets the learner write or fix the \`for\` line (its start, condition or step) in a codeRunner, and the app checks what the program prints: its brief names the line to write and the exact output once it's right
      - Ideally the application is a codeRunner in a realistic task (a countdown, the numbers of a queue's tickets, a table of a few prices) whose brief names the line the learner writes and what the program prints when it's right; never a program the learner only runs
      - Checks keep the classic off-by-one trap: \`<=\` against \`<\` printing one number too many or too few
    `,
    expected: { practiceTemplates: ["codeRunner"] },
    id: "pt-javascript-for",
    language: "pt",
    lessonCanDo: "Escrever um laço for que repete uma ação um número certo de vezes",
    lessonDescription:
      "Como o laço for repete um bloco de código contando de um valor a outro, e como escolher onde ele começa e para.",
    lessonTitle: "O laço for",
    level: "beginner",
    skills: ["Escrever um laço for com início, condição e passo"],
  }),
  practiceCase({
    chapterLessons: outlinedAfter([
      "Pitch comparison",
      "Pitch matching",
      "Note duration",
      "Musical rests",
      "Melody",
    ]),
    chapterTitle: "Musical notes and melodies",
    courseTitle: "Music",
    expectations: `
      - MUST be in US English
      - Pitch and duration are things the learner hears, so the lesson plays notes: a keyboardFretboard or notationPlayer explored on an explanation or as practice, such as hearing a low and a high note and saying which is higher, or a short and a long note
      - A regression to avoid (production, 10 Dec 2026): a lesson about a note's pitch and duration that never played a sound, with only explanations about humming and text checks
    `,
    expected: {},
    id: "en-musical-notes",
    language: "en",
    lessonCanDo: "Make one steady sung sound with a clear height and length.",
    lessonDescription: "Explore a single hummed note to understand its pitch and duration.",
    lessonTitle: "Musical notes",
    level: "beginner",
    origin: "production",
    skills: ["Recognize and make a musical note"],
  }),
  practiceCase({
    chapterLessons: outlinedAfter(["Probability of a sum", "Independent events"]),
    chapterTitle: "Chance with dice",
    courseTitle: "Probability",
    expectations: `
      - MUST be in US English
      - Listing every outcome of two dice is a grid where each cell combines a row and a column: the learner reads a combinationGrid (rule "sum") of the 36 outcomes and counts the cells that give a sum, rather than only reading a table of them
      - Checks keep the classic trap: counting 11 sums (2 to 12) as 11 equally likely outcomes instead of 36
    `,
    expected: {},
    id: "en-two-dice-outcomes",
    language: "en",
    lessonCanDo: "List all the outcomes of rolling two dice and count how many give each sum",
    lessonDescription:
      "Why rolling two dice has 36 equally likely outcomes, and how many of them make each sum.",
    lessonTitle: "Outcomes of two dice",
    level: "beginner",
    skills: ["List the outcomes of two dice and count the ways to make a sum"],
  }),
];

function outlinedAfter(titles: readonly string[]) {
  return titles.map((title) => ({ order: "after" as const, title }));
}
