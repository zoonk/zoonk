import { t } from "../_utils/localize";
import { withPractice } from "./content";
import { trainingCovers } from "./covers/training-covers";
import { type SeedCourse, type SeedLesson } from "./types";

const foldHalves: SeedLesson = withPractice(
  {
    description: t(
      "Teach halves and quarters with one sheet of paper.",
      "Ensine metades e quartos com uma folha de papel.",
    ),
    key: "fold-halves",
    minutes: 6,
    skills: ["fold-fractions"],
    title: t("One sheet, every fraction", "Uma folha, todas as frações"),
  },
  {
    answer: t("Fold it again and count", "Dobrar de novo e contar"),
    correction: t(
      "A rule said first is a rule to forget. The fold shows why it works.",
      "Uma regra dita antes é fácil de esquecer. A dobra mostra por que ela funciona.",
    ),
    distractor: t(
      "Write the rule for equal fractions on the board",
      "Escrever no quadro a regra das frações equivalentes",
    ),
    example: t(
      "Everyone folds a sheet in half and colors one part. They fold it again: the color didn’t change, and now it’s two of four. Nobody was told that one half is two quarters. They saw it.",
      "Todos dobram uma folha ao meio e pintam uma parte. Dobram de novo: a cor não mudou, e agora são duas de quatro. Ninguém disse que metade é dois quartos. Eles viram.",
    ),
    question: t(
      "Half the class thinks 2/4 is more than 1/2. What do you do first?",
      "Metade da turma acha que 2/4 é mais que 1/2. O que você faz primeiro?",
    ),
    reason: t(
      "The colored part stays the same size while the numbers change.",
      "A parte pintada continua do mesmo tamanho enquanto os números mudam.",
    ),
    takeaway: t("Let them see it before you name it.", "Deixe que vejam antes de dar o nome."),
  },
);

const askWhy: SeedLesson = withPractice(
  {
    description: t(
      "Turn a wrong answer into the best minute of the class.",
      "Faça de uma resposta errada o melhor minuto da aula.",
    ),
    key: "ask-why",
    minutes: 5,
    skills: ["use-mistakes"],
    title: t("A wrong answer worth asking about", "Uma resposta errada que vale a pergunta"),
  },
  {
    answer: t("“How did you get there?”", "“Como você chegou nisso?”"),
    correction: t(
      "It ends the talk, and you still don’t know what they thought.",
      "Isso encerra a conversa, e você continua sem saber o que ele pensou.",
    ),
    distractor: t("“Not quite. Who can help?”", "“Quase. Quem pode ajudar?”"),
    example: t(
      "Someone adds 1/2 and 1/3 and gets 2/5. Asked how, they say they added the tops and the bottoms. Four others nod. Now you know what to teach.",
      "Alguém soma 1/2 e 1/3 e chega a 2/5. Você pergunta como, e a resposta é: somei em cima e embaixo. Outros quatro concordam. Agora você sabe o que ensinar.",
    ),
    question: t(
      "A student says 1/2 + 1/3 = 2/5. What do you say?",
      "Um aluno diz que 1/2 + 1/3 = 2/5. O que você responde?",
    ),
    reason: t(
      "Their way of thinking comes out, and others hear their own in it.",
      "O raciocínio aparece, e outros reconhecem o deles.",
    ),
    takeaway: t(
      "Ask how before you say whether it’s right.",
      "Pergunte como antes de dizer se está certo.",
    ),
  },
);

const checkAtTheDoor: SeedLesson = withPractice(
  {
    description: t(
      "Know who got it before the class ends.",
      "Saiba quem entendeu antes de a aula acabar.",
    ),
    key: "check-at-the-door",
    minutes: 4,
    skills: ["check-quickly"],
    title: t("One question at the door", "Uma pergunta na saída"),
  },
  {
    answer: t(
      "One question on what they just learned",
      "Uma pergunta sobre o que acabaram de aprender",
    ),
    correction: t(
      "Everyone nods, and you find out at the test.",
      "Todos dizem que sim, e você só descobre na prova.",
    ),
    distractor: t("“Did everybody understand?”", "“Todo mundo entendeu?”"),
    example: t(
      "Three minutes before the end, everyone answers one question on a slip of paper. You sort them into two piles on the way out. Tomorrow starts with the smaller one.",
      "Três minutos antes do fim, todos respondem a uma pergunta em um papelzinho. Você separa em duas pilhas na saída. A aula de amanhã começa pela menor.",
    ),
    question: t("How do you find out who’s lost today?", "Como descobrir hoje quem se perdeu?"),
    reason: t("Each answer is one student’s own.", "Cada resposta é de um aluno só."),
    takeaway: t(
      "A short check today saves a week later.",
      "Uma checagem curta hoje poupa uma semana depois.",
    ),
  },
);

function toSkill(key: string, { description, title }: SeedLesson) {
  return { description, key, level: "beginner", name: title } as const;
}

/** Zoonk's own courses, written for whoever teaches. */
export const trainingCourses: readonly SeedCourse[] = [
  {
    category: "math",
    chapters: [
      {
        description: foldHalves.description,
        key: "see-it",
        lessons: [foldHalves],
        level: "beginner",
        objectives: [foldHalves.description],
        title: t("See it first", "Ver primeiro"),
      },
      {
        description: askWhy.description,
        key: "talk-about-it",
        lessons: [askWhy],
        level: "beginner",
        objectives: [askWhy.description],
        title: t("Talk about it", "Conversar sobre isso"),
      },
    ],
    covers: { "ask-why": trainingCovers.askWhy, "fold-halves": trainingCovers.foldHalves },
    description: t(
      "Fractions with paper, talk and mistakes worth keeping.",
      "Frações com papel, conversa e erros que ajudam.",
    ),
    format: "core",
    items: [],
    key: "teach-fractions",
    languages: ["en", "pt"],
    skills: [toSkill("fold-fractions", foldHalves), toSkill("use-mistakes", askWhy)],
    slug: t("teach-fractions", "ensinar-fracoes"),
    title: t("Teach fractions with paper", "Ensinar frações com papel"),
  },
  {
    category: "math",
    chapters: [
      {
        description: checkAtTheDoor.description,
        key: "before-the-end",
        lessons: [checkAtTheDoor],
        level: "beginner",
        objectives: [checkAtTheDoor.description],
        title: t("Before the class ends", "Antes de a aula acabar"),
      },
    ],
    covers: { "check-at-the-door": trainingCovers.checkAtTheDoor },
    description: t(
      "Quick ways to know who needs you.",
      "Jeitos rápidos de saber quem precisa de você.",
    ),
    format: "core",
    items: [],
    key: "check-in-class",
    languages: ["en", "pt"],
    skills: [toSkill("check-quickly", checkAtTheDoor)],
    slug: t("check-in-class", "verificar-em-aula"),
    title: t("Know who got it", "Saber quem entendeu"),
  },
];
