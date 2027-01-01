import { type TransactionClient } from "../../index";
import { type Localized, type SeedLanguage, en, pt } from "../_utils/localize";
import { outlineLesson, skill, withPractice } from "../library/content";
import { libraryIds } from "../library/library-ids";
import { type SeedCourse } from "../library/types";
import { writeLibraryCourse } from "../library/write-course";
import { writeLessonPictures } from "../library/write-lesson-pictures";

/** Written here only for a course's last questions. The other lessons are on drawings, which core writes. */
type Taught = {
  /** What they can do after it. */
  does: Localized;
  key: string;
  /** Its name in the pictures every lesson is offered. */
  picture: string;
  practice?: Parameters<typeof withPractice>[1];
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
  const written = lessons.map(({ does, key: lesson, practice, title: name }) => {
    const outline = outlineLesson(lesson, { description: does, title: name }, [lesson]);
    return practice ? withPractice(outline, practice) : outline;
  });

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
      does: en("Answer the question first, with a day in it."),
      key: "answer-first",
      picture: "speech bubble",
      title: en("Answer first"),
    },
    {
      does: en("Keep a customer when the answer is somewhere else."),
      key: "keep-them",
      picture: "clock",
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
      does: en("Tell from the delivery day what you can offer."),
      key: "the-day-decides",
      picture: "delivery truck",
      title: en("The day decides"),
    },
    {
      does: en("Open with what you can do."),
      key: "say-what-you-can",
      picture: "gift card",
      title: en("Say what you can do"),
    },
    {
      does: en("Pick the right offer for any day."),
      key: "refunds-check",
      picture: "wrench",
      practice: {
        answer: en("We repair it, free"),
        correction: en("Credit ended on day 90. The repair is still hers."),
        distractor: en("Store credit"),
        example: en("One last question, on what we do every week."),
        question: en("A chair’s leg came loose 200 days after the delivery. What do you offer?"),
        reason: en("After day 90 we repair, for two years."),
        takeaway: en("Money, credit, repair: in that order, by the day."),
      },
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
      does: en("Know what nobody lifts alone."),
      key: "two-people",
      picture: "sofa",
      title: en("What takes two"),
    },
    {
      does: en("Turn with a load without turning your back."),
      key: "turn-with-your-feet",
      picture: "running shoe",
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
      does: pt("Trocar o horário na mesma conversa."),
      key: "dois-horarios",
      picture: "calendar",
      title: pt("Ofereça dois horários"),
    },
    {
      does: pt("Descobrir por que a pessoa quer desmarcar."),
      key: "o-motivo",
      picture: "speech bubble",
      title: pt("Descubra o motivo"),
    },
    {
      does: pt("Mandar a confirmação na hora certa."),
      key: "na-vespera",
      picture: "smartphone",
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
      does: en("Protect the corners before anything else."),
      key: "corners-first",
      picture: "workbench",
      title: en("Corners first"),
    },
    {
      does: en("Load glass so the road can't bend it."),
      key: "glass-travels-standing",
      picture: "delivery van",
      title: en("Glass travels standing"),
    },
    {
      does: en("Leave proof of how it left."),
      key: "photo-before-closing",
      picture: "camera",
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
  lessons: { id: string; isDrawn: boolean; key: string; minutes: number }[];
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
        isDrawn: !lesson.steps,
        key: lesson.key,
        minutes: lesson.minutes,
      })),
    ),
    title: course.title.in(language),
  };
}
