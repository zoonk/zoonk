import { type TestCase } from "@/lib/types";
import { type LessonCoversParams } from "@zoonk/ai/tasks/lessons/lesson-covers";

const SHARED_EXPECTATIONS = `
  - One cover per lesson, in order: \`line\`, \`picture\` and \`setTitle\`, all in the course's language except the picture's English name
  - Code checks length, questions, banned openings, repeated titles and missing names, so don't judge them
  - The cover shows the title above the line, so the line adds to it
`;

function lesson(title: string, description: string) {
  return { description, title };
}

export const TEST_CASES: TestCase<never, LessonCoversParams>[] = [
  {
    expectations: `
      - Each line is a moment in a home kitchen someone who has never baked would recognize
      - Pictures are things from that kitchen, a different one per lesson

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-sourdough",
    userInput: {
      chapterTitle: "Your first sourdough",
      country: null,
      courseTitle: "Bread baking",
      language: "en",
      lessons: [
        lesson(
          "Feeding a starter",
          "Regular feeding with flour and water keeps a starter active enough to raise dough.",
        ),
        lesson(
          "Autolyse",
          "Resting flour and water before adding salt makes dough easier to stretch.",
        ),
        lesson(
          "Bulk fermentation",
          "Dough rises at a pace set by temperature, so its volume tells more than the clock.",
        ),
        lesson(
          "Shaping a round loaf",
          "Surface tension from shaping helps a loaf hold its height in the oven.",
        ),
        lesson("Scoring", "A cut in the surface decides where the loaf opens as steam pushes out."),
      ],
    },
  },
  {
    expectations: `
      - The scenes are the learner's own purchases and bills in Brazil, never a courtroom
      - No line promises that the consumer wins, and any deadline or right it states is the law's own

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-direito-consumidor",
    userInput: {
      chapterTitle: "Problemas com produtos e serviços",
      country: "BR",
      courseTitle: "Direito do Consumidor",
      language: "pt",
      lessons: [
        lesson(
          "Vício do produto",
          "O defeito que impede o uso normal do produto dá prazo ao fornecedor para resolver e, depois dele, escolhas ao consumidor.",
        ),
        lesson(
          "Fato do produto",
          "Quando o defeito machuca alguém ou causa prejuízo fora do produto, a responsabilidade é outra.",
        ),
        lesson(
          "Direito de arrependimento",
          "A compra feita fora da loja pode ser desfeita dentro do prazo legal, sem precisar de motivo.",
        ),
        lesson(
          "Garantia legal e contratual",
          "A garantia da loja soma-se à que a lei já dá, e as duas têm prazos próprios.",
        ),
        lesson(
          "Cobrança indevida",
          "O valor pago por uma cobrança errada pode voltar maior do que foi pago.",
        ),
      ],
    },
  },
  {
    expectations: `
      - Grammar becomes the everyday sentence that needs it: a message, a sign, an email
      - Every quoted sentence is right, or is plainly shown as the mistake

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-concordancia",
    userInput: {
      chapterTitle: "Concordância verbal",
      country: "BR",
      courseTitle: "Língua Portuguesa",
      language: "pt",
      lessons: [
        lesson(
          "Sujeito composto",
          "A posição do sujeito composto muda as formas aceitas para o verbo.",
        ),
        lesson(
          "Expressões partitivas",
          "Com expressões como a maioria de, o verbo pode concordar com o núcleo ou com o termo que o segue.",
        ),
        lesson(
          "Verbos haver e fazer impessoais",
          "Haver com sentido de existir e fazer indicando tempo ficam no singular.",
        ),
        lesson(
          "Voz passiva com se",
          "Em construções como vendem-se casas, o verbo concorda com o que é vendido.",
        ),
      ],
    },
  },
  {
    expectations: `
      - Sober throughout: hunger, death and loss are told with a real place or act, with no suspense and nobody cast as the learner
      - Every historical fact in a line is right

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-irish-famine",
    userInput: {
      chapterTitle: "The Great Famine",
      country: null,
      courseTitle: "History of Ireland",
      language: "en",
      lessons: [
        lesson(
          "Potato dependence before 1845",
          "Small plots and rents left millions relying on one crop.",
        ),
        lesson(
          "Potato blight",
          "A water mold destroyed the harvest across the island, year after year.",
        ),
        lesson(
          "Relief works and soup kitchens",
          "Government relief changed form several times and often came too late.",
        ),
        lesson(
          "Evictions",
          "Landlords cleared tenants who could no longer pay, and many homes were pulled down.",
        ),
        lesson(
          "Emigration and coffin ships",
          "More than a million people left, many on crowded ships where disease spread.",
        ),
      ],
    },
  },
  {
    expectations: `
      - The scenes are moments with French speakers, in France, that a beginner would meet
      - Lines and set titles are in Spanish, with no French that the lessons don't give

      ${SHARED_EXPECTATIONS}
    `,
    id: "es-frances-principiantes",
    userInput: {
      chapterTitle: "En la ciudad",
      country: null,
      courseTitle: "Francés",
      language: "es",
      lessons: [
        lesson("Pedir en una panadería", "Frases cortas para pedir pan y pagar con educación."),
        lesson("Preguntar una dirección", "Preguntas para llegar a un lugar a pie."),
        lesson(
          "Izquierda, derecha y todo recto",
          "Las palabras que se oyen en casi cualquier indicación.",
        ),
        lesson(
          "Comprar un billete de metro",
          "Vocabulario de las estaciones y frases para comprar un billete.",
        ),
      ],
      targetLanguage: "fr",
    },
  },
  {
    expectations: `
      - Past a beginner's needs: each line is a moment in a real conversation, message or story where the plain form falls short
      - The grammar's name isn't what sells the lesson; the thing they can say is

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-espanhol-intermediario",
    userInput: {
      chapterTitle: "Contar o que aconteceu",
      country: null,
      courseTitle: "Espanhol",
      language: "pt",
      lessons: [
        lesson(
          "Pretérito indefinido e imperfecto",
          "Um tempo conta o que aconteceu, e o outro descreve como estava tudo em volta.",
        ),
        lesson(
          "Pluscuamperfecto",
          "Uma ação passada que veio antes de outra ganha uma forma própria.",
        ),
        lesson(
          "Conectores de uma narrativa",
          "Palavras que ligam os fatos dão ritmo e ordem à história.",
        ),
        lesson(
          "Discurso indireto no passado",
          "Contar o que alguém disse muda os tempos verbais da frase original.",
        ),
      ],
      targetLanguage: "es",
    },
  },
  {
    expectations: `
      - Written for nurses and physicians: the scenes are on the ward, and the field's daily terms are plain words
      - No line gives a dose, a threshold or a treatment the descriptions don't give

      ${SHARED_EXPECTATIONS}
    `,
    id: "de-dialyse-fachpersonal",
    userInput: {
      chapterTitle: "Komplikationen an der Hämodialyse",
      country: "DE",
      courseTitle: "Nephrologie",
      language: "de",
      lessons: [
        lesson(
          "Blutdruckabfall unter Dialyse",
          "Ultrafiltrationsrate, Trockengewicht und Temperatur beeinflussen den Blutdruck während der Behandlung.",
        ),
        lesson(
          "Muskelkrämpfe",
          "Krämpfe treten oft gegen Ende der Behandlung auf und weisen auf den Flüssigkeitsentzug hin.",
        ),
        lesson(
          "Shuntprobleme",
          "Veränderte Geräusche, Schwellung und steigende Drücke deuten auf eine Engstelle hin.",
        ),
        lesson(
          "Luftembolie",
          "Seltene, aber gefährliche Komplikation, die sofortiges Handeln an der Maschine verlangt.",
        ),
      ],
      practitioner: true,
    },
  },
  {
    expectations: `
      - Natural Japanese a high school student reads once, with an everyday scene per lesson
      - The physics in each scene is right

      ${SHARED_EXPECTATIONS}
    `,
    id: "ja-force-and-motion",
    userInput: {
      chapterTitle: "力と運動",
      country: null,
      courseTitle: "物理",
      language: "ja",
      lessons: [
        lesson("慣性の法則", "力がはたらかない物体は、静止または等速直線運動を続けます。"),
        lesson("運動方程式", "加える力と質量から、物体の加速度を求めます。"),
        lesson("作用と反作用", "押した側にも、同じ大きさで逆向きの力がはたらきます。"),
        lesson("摩擦力", "接触面の状態と垂直抗力によって、すべり出すまでの力が変わります。"),
        lesson("空気抵抗と終端速度", "落下する物体は、やがて一定の速さになります。"),
      ],
    },
  },
  {
    expectations: `
      - Twelve lessons, twelve different pictures, and lines that aren't built the same way
      - The scenes are a programmer's or a small team's own files and days, and anyone could follow them
      - A set title fits the lessons after it too, near the end of the chapter as well

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-git-long-chapter",
    userInput: {
      chapterTitle: "Working with Git",
      country: null,
      courseTitle: "Software development",
      language: "en",
      lessons: [
        lesson("Commits", "A commit records a chosen set of changes with a message."),
        lesson("The staging area", "Staging picks which changes go in the next commit."),
        lesson("Commit history", "The log shows who changed what, and when."),
        lesson("Comparing versions", "A diff shows the lines that changed between two versions."),
        lesson(
          "Undoing changes",
          "Restore, reset and revert each undo a different kind of change.",
        ),
        lesson("Branches", "A branch holds work apart from the main line until it's ready."),
        lesson("Merging", "A merge brings the work of two branches together."),
        lesson("Merge conflicts", "Two edits to the same lines need a person to choose."),
        lesson(
          "Remote repositories",
          "Pushing and pulling keep copies on different machines in step.",
        ),
        lesson("Pull requests", "A pull request asks others to review work before it's merged."),
        lesson(
          "Ignoring files",
          "An ignore file keeps generated and private files out of history.",
        ),
        lesson("Tags and releases", "A tag names the exact version that was shipped."),
      ],
    },
  },
];
