// The exam goal's Plan tab, built from story.exam.
import { JourneyScreen } from "@repo/packages/learn/src/journey/journey-screen.tsx";
import { getPlanTopics } from "@repo/packages/learn/src/journey/preparation/study-counts.ts";
import { toSyllabusSection } from "@repo/packages/learn/src/syllabus/syllabus-section-view.ts";
import { type SyllabusView } from "@repo/packages/learn/src/syllabus/syllabus-types.ts";
import { type ComponentProps, useEffect } from "react";
import { actions } from "../learn/common";
import { cells, chapter, pathPlan, phase, preparationAt } from "../learn/plan";
import { areaColor, story, type Lang } from "../story";
import { AppFrame, NOOP } from "./shell";

type Props = ComponentProps<typeof JourneyScreen>;

function slug(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
}

/** The exam's path: its phases sized by their lessons, the first under way, its date as a fact. */
export function examPlanView(lang: Lang): Props["plan"] {
  const exam = story[lang].exam;
  const phases: [Props["plan"]["phases"][number]["kind"], number, number][] = [
    ["foundations", 9, 40],
    ["gaps", 0, 36],
    ["learn", 0, 30],
    ["practice", 0, 14],
  ];

  const plan = pathPlan({
    goalId: "exam",
    phases: phases.map(([kind, done, total], index) =>
      phase({
        chapters: [
          chapter({
            cells: index === 0 ? cells(done % 6, 6) : null,
            lessonsDone: index === 0 ? done : 0,
            lessonsTotal: total,
            state: index === 0 ? "current" : "upcoming",
            title: exam.subjects[index % exam.subjects.length]!.name,
          }),
        ],
        index,
        kind,
        lessonsDone: done,
        lessonsTotal: total,
        name: null,
        state: index === 0 ? "current" : "upcoming",
      }),
    ),
  });

  return {
    ...plan,
    areas: exam.subjects.map((subject) => ({
      colorKey: areaColor(lang, subject.name),
      focusPart: null,
      focused: false,
      name: subject.name,
      partOf: null,
      pastBasics: false,
      reduced: false,
      skillCount: 12,
      skipped: false,
    })),
    examDate: {
      date: exam.date,
      earlierNotice: false,
      estimated: false,
      namedMonth: false,
      noSitting: null,
      noticeDay: null,
      over: false,
    },
  };
}

export function examSyllabus(lang: Lang): SyllabusView {
  const exam = story[lang].exam;

  return {
    courseWeights: null,
    examDocument: "notice",
    fromMaterial: false,
    hasNotice: true,
    goal: { displayName: exam.title, id: "exam", kind: "exam", title: exam.title },
    kind: "notice",
    knownTopicsReturn: "practice",
    lessons: { done: 14, known: 2, total: 120 },
    noticeUrl: null,
    passMarks: null,
    questionsSource: null,
    sharedExams: [],
    subjects: exam.subjects.map((subject) => ({
      areas: [subject.name],
      chapters: [],
      covers: [],
      leftOut: [],
      displayWeight: null,
      group: null,
      imageUrl: null,
      key: slug(subject.name),
      lessonsDone: Math.round(subject.progress * 60),
      lessonsKnown: 0,
      lessonsTotal: 60,
      mastery: { answered: 8, correct: 6 },
      matrix: [],
      name: subject.name,
      notPlannedReason: null,
      preparation: subject.progress,
      questions: null,
      share: 1 / exam.subjects.length,
      sharedWith: [],
      shortName: subject.name,
      source: "notice",
      topicFrequencySource: null,
      topics: [],
      topicsKnown: 0,
      topicsStudied: 2,
    })),
    topicCount: 0,
    topicsMapped: true,
    writtenPractice: null,
  };
}

/** Taps the first element matching `selector` once the screen has painted (opens a sheet for a still). */
export function useTapOnMount(selector: string | null, delay = 300) {
  useEffect(() => {
    if (!selector) return;
    const timer = setTimeout(() => document.querySelector<HTMLElement>(selector)?.click(), delay);
    return () => clearTimeout(timer);
  }, [selector, delay]);
}

export function ExamPlan({ lang }: { lang: Lang }) {
  const exam = story[lang].exam;
  const plan = examPlanView(lang);
  const syllabus = examSyllabus(lang);

  return (
    <AppFrame goal="exam" lang={lang} tab="journey">
      <JourneyScreen
        actions={actions<Props["actions"]>({})}
        end={{ certificates: null, startNextLevel: async () => true }}
        goal={{ displayName: exam.title, kind: "exam", timeZone: "America/Sao_Paulo" }}
        goalStatus={{ onSetStatus: async () => "saved", status: "active" }}
        outliningNext={false}
        links={{
          call: ({ blockId }) => `/call/${blockId}`,
          challenge: (id: string) => `/challenge/${id}`,
          chapter: (id: string) => `/content/chapters/${id}`,
          completedLessons: null,
          course: () => "/course",
          exam: "/exam",
          focusTest: "/focus-test",
          levelTest: "/level-test",
          mindMaps: null,
          mocks: "/mock/new",
          placementTest: "/placement-test",
          savedLessons: null,
          subject: (key: string) => `/plan/${key}`,
        }}
        plan={plan}
        refresh={NOOP}
        shareHref="/plan-link/plan"
        standing={{
          forExam: true,
          kind: "preparation",
          lessons: syllabus.lessons,
          preparation: preparationAt({ goalId: "exam", value: exam.preparation }),
          stillNeeded: { areas: [], left: 0, rule: "examWeighted" },
          topics: getPlanTopics(syllabus),
        }}
        syllabus={toSyllabusSection(syllabus)}
        tutor={{ buddy: { kind: "zu", name: null }, href: "/buddy" }}
      />
    </AppFrame>
  );
}
