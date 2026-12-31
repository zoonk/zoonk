import { type TransactionClient } from "../../index";
import { type Localized, type SeedLanguage, en, pt } from "../_utils/localize";
import { outlineLesson, skill, withPractice } from "../library/content";
import { libraryIds } from "../library/library-ids";
import { type SeedCourse } from "../library/types";
import { writeLibraryCourse } from "../library/write-course";
import { writeLessonPictures } from "../library/write-lesson-pictures";

type Taught = Parameters<typeof withPractice>[1] & {
  /** What they can do after it. */
  does: Localized;
  key: string;
  /** Its name in the pictures every lesson is offered. */
  picture: string;
  title: Localized;
};

/** One chapter of short lessons, as a company's writer makes them. Its last one can be the check. */
function ownCourse({
  key,
  language,
  lessons,
  title,
}: {
  key: string;
  language: SeedLanguage;
  lessons: readonly Taught[];
  title: Localized;
}): SeedCourse {
  const written = lessons.map(
    ({ does, key: lesson, picture: _picture, title: name, ...practice }) =>
      withPractice(outlineLesson(lesson, { description: does, title: name }, [lesson]), practice),
  );

  return {
    category: "business",
    chapters: [
      {
        description: title,
        key,
        lessons: written,
        level: "beginner",
        objectives: lessons.map(({ does }) => does),
        title,
      },
    ],
    covers: Object.fromEntries(
      lessons.map(({ does, key: lesson, picture, title: name }) => [
        lesson,
        { line: does, picture, setTitle: name },
      ]),
    ),
    description: title,
    format: "core",
    items: [],
    key,
    languages: [language],
    skills: lessons.map(({ does, key: lesson, title: name }) =>
      skill(lesson, "beginner", { description: does, name }),
    ),
    slug: language === "en" ? en(key) : pt(key),
    title,
  };
}

const answering = ownCourse({
  key: "finch-answering",
  language: "en",
  lessons: [
    {
      answer: en("“I can see your sofa left on Tuesday. It’s with you by Friday.”"),
      correction: en("“Soon” makes them write again tomorrow, with the same question."),
      distractor: en("“It’s on its way and should be with you soon.”"),
      does: en("Answer the question first, with a day in it."),
      example: en(
        "A customer asks where a lamp is. **“It’s with you on Thursday”** answers. A paragraph about how busy we are doesn’t.",
      ),
      key: "answer-first",
      picture: "speech bubble",
      question: en("“Where’s my sofa?” What do you write first?"),
      reason: en("It says what you know and gives a day to count on."),
      takeaway: en("The answer goes first, with a day in it."),
      title: en("Answer first"),
    },
    {
      answer: en("“I’ll ask the warehouse and write to you by 4.”"),
      correction: en("Nobody else is going to look. The customer stays with you."),
      distractor: en("“That’s the warehouse’s side, I’m afraid.”"),
      does: en("Keep a customer when the answer is somewhere else."),
      example: en(
        "You don’t know why a delivery stopped. You don’t need to: you need to say **who you’ll ask and when you’ll be back**.",
      ),
      key: "keep-them",
      picture: "clock",
      question: en("You don’t know why a delivery stopped. What do you say?"),
      reason: en("They know what happens next, and that it’s you who does it."),
      takeaway: en("Say who you’ll ask, and by when you’ll be back."),
      title: en("When you don’t know"),
    },
  ],
  title: en("How we answer customers"),
});

const refunds = ownCourse({
  key: "finch-refunds",
  language: "en",
  lessons: [
    {
      answer: en("Store credit, for the full price"),
      correction: en("Money back ended on day 30. Offer the credit before saying no."),
      distractor: en("Her money back"),
      does: en("Tell from the delivery day what you can offer."),
      example: en(
        "Count from the delivery, not from the order. **Up to day 30:** money back. **Up to day 90:** store credit. **After that:** we repair it.",
      ),
      key: "the-day-decides",
      picture: "delivery truck",
      question: en("Marta’s lamp arrived 41 days ago. It works, she just doesn’t like it."),
      reason: en("Day 41 is past the first month, and well inside the 90 days."),
      takeaway: en("The delivery day tells you what to offer."),
      title: en("The day decides"),
    },
    {
      answer: en("“I can give you the full price in store credit today.”"),
      correction: en("She hears a no, and the offer that was there for her never comes."),
      distractor: en("“Unfortunately, our policy is 30 days.”"),
      does: en("Open with what you can do."),
      example: en(
        "Two true answers: “it’s too late for a refund” and **“I can give you the full price in credit”**. Only one of them keeps a customer.",
      ),
      key: "say-what-you-can",
      picture: "gift card",
      question: en("How do you start your answer to Marta?"),
      reason: en("It’s the same rule, told from the side that helps her."),
      takeaway: en("Say what you can do before what you can’t."),
      title: en("Say what you can do"),
    },
    {
      answer: en("We repair it, free"),
      correction: en("Credit ended on day 90. The repair is still hers."),
      distractor: en("Store credit"),
      does: en("Pick the right offer for any day."),
      example: en("One last question, on what we do every week."),
      key: "refunds-check",
      picture: "wrench",
      question: en("A chair’s leg came loose 200 days after the delivery. What do you offer?"),
      reason: en("After day 90 we repair, for two years."),
      takeaway: en("Money, credit, repair: in that order, by the day."),
      title: en("Which offer?"),
    },
  ],
  title: en("Refunds after 30 days"),
});

const lifting = ownCourse({
  key: "finch-lifting",
  language: "en",
  lessons: [
    {
      answer: en("Ask Elena for a second person"),
      correction: en("Nobody lifts a sofa alone here, however short the way is."),
      distractor: en("Take it alone, it’s only to the van"),
      does: en("Know what nobody lifts alone."),
      example: en("Over **50 pounds**, or longer than you are: two people, always."),
      key: "two-people",
      picture: "sofa",
      question: en("A 70-pound sofa has to go to the van, ten steps away. What do you do?"),
      reason: en("Weight decides, not distance."),
      takeaway: en("Over 50 pounds, two people."),
      title: en("What takes two"),
    },
    {
      answer: en("Feet first, then your body"),
      correction: en("Turning your back with a weight in your arms is how most backs go."),
      distractor: en("Turn from the waist, it’s quicker"),
      does: en("Turn with a load without turning your back."),
      example: en("Knees bent, load close, and **your feet turn before you do**."),
      key: "turn-with-your-feet",
      picture: "running shoe",
      question: en("You’re holding a box and have to turn to the shelf. What moves first?"),
      reason: en("Your back stays straight the whole way."),
      takeaway: en("Turn with your feet."),
      title: en("Turn with your feet"),
    },
  ],
  title: en("Safe lifting"),
});

const confirming = ownCourse({
  key: "ipe-confirming",
  language: "pt",
  lessons: [
    {
      answer: pt("“Posso trocar para quinta às 10h ou sexta às 15h. Qual fica melhor?”"),
      correction: pt("Ela desmarca, e a cadeira fica vazia na terça."),
      distractor: pt("“Tudo bem, quando puder a senhora liga de novo.”"),
      does: pt("Trocar o horário na mesma conversa."),
      example: pt(
        "Quem desmarca sem outro dia quase nunca volta. **Ofereça dois horários** antes de dizer que tudo bem.",
      ),
      key: "dois-horarios",
      picture: "calendar",
      question: pt("Dona Célia quer desmarcar a consulta de terça. O que você responde?"),
      reason: pt("Dois horários são fáceis de escolher, e ela sai com um deles."),
      takeaway: pt("Antes de desmarcar, ofereça dois horários."),
      title: pt("Ofereça dois horários"),
    },
    {
      answer: pt("“O que a senhora sente quando pensa em vir?”"),
      correction: pt("A pressa faz ela inventar outro motivo."),
      distractor: pt("“Mas a senhora já desmarcou duas vezes.”"),
      does: pt("Descobrir por que a pessoa quer desmarcar."),
      example: pt(
        "Muita gente diz que é o horário, e é **medo ou dinheiro**. Uma pergunta calma mostra qual.",
      ),
      key: "o-motivo",
      picture: "speech bubble",
      question: pt("Ela diz que “está corrido” pela terceira vez. O que você pergunta?"),
      reason: pt("Ela pode dizer que tem medo, e aí dá para ajudar."),
      takeaway: pt("Pergunte uma vez, com calma, e escute."),
      title: pt("Descubra o motivo"),
    },
    {
      answer: pt("Na véspera, com o dia, a hora e o nome dela"),
      correction: pt("Com uma semana, ela responde sim e esquece."),
      distractor: pt("Uma semana antes, para todo mundo de uma vez"),
      does: pt("Mandar a confirmação na hora certa."),
      example: pt(
        "Uma mensagem curta **na véspera** dá tempo de chamar alguém da lista de espera.",
      ),
      key: "na-vespera",
      picture: "smartphone",
      question: pt("Quando você manda a mensagem de confirmação?"),
      reason: pt("Ela ainda lembra no dia seguinte, e você ainda consegue encaixar alguém."),
      takeaway: pt("Confirme na véspera, pelo nome."),
      title: pt("Na véspera"),
    },
  ],
  title: pt("Confirmar consulta sem perder o paciente"),
});

const packing = ownCourse({
  key: "finch-packing",
  language: "en",
  lessons: [
    {
      answer: en("The corners"),
      correction: en("The top breaks last. A knock on a corner is what cracks it."),
      distractor: en("The top"),
      does: en("Protect the corners before anything else."),
      example: en(
        "Glass breaks from its **corners**. Foam goes on all four first, then paper tape holds it. Tape never touches the glass.",
      ),
      key: "corners-first",
      picture: "workbench",
      question: en("A glass table is out of its frame. What do you wrap first?"),
      reason: en("A corner takes the knock, so it gets the foam."),
      takeaway: en("Corners first, all four."),
      title: en("Corners first"),
    },
    {
      answer: en("Standing, against the wall of the van"),
      correction: en("Lying flat, every bump of the road bends it."),
      distractor: en("Flat, under the chairs"),
      does: en("Load glass so the road can't bend it."),
      example: en(
        "Glass travels **standing**, on its long side, tied to the wall in two places. Nothing leans on it.",
      ),
      key: "glass-travels-standing",
      picture: "delivery van",
      question: en("Where does the glass top go in the van?"),
      reason: en("On its side, it holds its own weight."),
      takeaway: en("Glass stands, and nothing leans on it."),
      title: en("Glass travels standing"),
    },
    {
      answer: en("A photo of each corner"),
      correction: en("A photo of the whole box shows nobody whether a corner was chipped."),
      distractor: en("A photo of the closed box"),
      does: en("Leave proof of how it left."),
      example: en(
        "Before the box closes, take a **photo of each corner** and add them to the order. If it arrives broken, Support knows where.",
      ),
      key: "photo-before-closing",
      picture: "camera",
      question: en("The table is wrapped. What do you do before closing the box?"),
      reason: en("The corners are what breaks, so they're what the photos show."),
      takeaway: en("Four photos, then close the box."),
      title: en("Four photos before you close it"),
    },
  ],
  title: en("Pack a glass table so it never breaks"),
});

const COURSES = { answering, confirming, lifting, packing, refunds };

const COURSE_PICTURES = {
  answering: "headphones",
  confirming: "reception bell",
  lifting: "toolbox",
  packing: "dinner table",
  refunds: "receipt",
} as const satisfies Record<keyof typeof COURSES, string>;

export type SeedTeamsCourse = keyof typeof COURSES;

export type SeededTeamsCourse = {
  courseId: string;
  iconId: string | null;
  language: SeedLanguage;
  lessons: { id: string; minutes: number }[];
  title: string;
};

/** Writes one of a company's own courses, private to it, and says what somebody would play in it. */
export async function writeSeedTeamsCourse(
  db: TransactionClient,
  { course: key, organizationId }: { course: SeedTeamsCourse; organizationId: string },
): Promise<SeededTeamsCourse> {
  const course = COURSES[key];
  const [language = "en"] = course.languages;
  const picture = COURSE_PICTURES[key];

  const pictureIds = await writeLessonPictures({ courses: [course], db, named: [picture] });

  await writeLibraryCourse({
    company: { isPrivate: true, organizationId },
    course,
    db,
    organizationId,
    pictureIds,
  });

  return {
    courseId: libraryIds.course(course.key, language),
    iconId: pictureIds.get(picture) ?? null,
    language,
    lessons: course.chapters.flatMap(({ lessons }) =>
      lessons.map((lesson) => ({
        id: libraryIds.lesson(course.key, lesson.key, language),
        minutes: lesson.minutes,
      })),
    ),
    title: course.title.in(language),
  };
}
