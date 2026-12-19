import { countSkillStates } from "@repo/packages/core/src/learner/mastery-state.ts";
// Plan tab views (plan-career, plan-learn): the real JourneyScreen / SubjectScreen with view models built from story.ts.
import { cutLevel } from "@repo/packages/core/src/plans/path/cut-path-stages.ts";
import { getCloserKind } from "@repo/packages/core/src/plans/path/path-stages.ts";
import { type PlanPathView } from "@repo/packages/core/src/plans/plan-path-view-contract.ts";
import { getPreparationStage } from "@repo/packages/core/src/preparation/preparation-math.ts";
import { measurePreparation } from "@repo/packages/core/src/preparation/section-preparation.ts";
import {
  JourneyScreen,
  type JourneyLinks,
  type JourneyStanding,
} from "@repo/packages/learn/src/journey/journey-screen.tsx";
import { getPlanTopics } from "@repo/packages/learn/src/journey/preparation/study-counts.ts";
import { type PlanTopics } from "@repo/packages/learn/src/journey/preparation/use-preparation-parts.ts";
import { LearnProvider } from "@repo/packages/learn/src/learn-provider.tsx";
import { LearnBottomNavigation } from "@repo/packages/learn/src/shell/learn-navigation.tsx";
import {
  LearnShell,
  LearnShellContent,
  LearnShellMain,
} from "@repo/packages/learn/src/shell/learn-shell.tsx";
import { namesModules } from "@repo/packages/learn/src/syllabus/names-modules.ts";
import { SubjectScreen } from "@repo/packages/learn/src/syllabus/subject-screen.tsx";
import { toSyllabusSection } from "@repo/packages/learn/src/syllabus/syllabus-section-view.ts";
import {
  type SyllabusSubject,
  type SyllabusView,
} from "@repo/packages/learn/src/syllabus/syllabus-types.ts";
import { AskTutorEntry, AskTutorScope } from "@repo/packages/player/src/questions/ask-tutor.tsx";
import { type ComponentProps, useEffect, useMemo, type ReactNode } from "react";
import { ADAPTERS, CAREER_GOAL_ID, LEARN_GOAL_ID, S, TabShell, ZU, type ViewProps } from "./common";

declare global {
  interface Window {
    /** Set once a view's scripted taps have run, so a capture waits for them. */
    __scripted?: boolean;
  }
}

const TODAY = "2026-11-03";

type PathStage = PlanPathView["stages"][number];
type PathChapter = PathStage["chapters"][number];

function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function uuid(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `5b0e8a52-6f0b-4a8e-9a43-${hash.toString(16).padStart(12, "0").slice(-12)}`;
}

/** The current chapter draws its lessons as cells: done, then the next, then the rest. */
export function cells(done: number, total: number): PathChapter["cells"] {
  return Array.from({ length: total }, (_, index) =>
    index < done ? "done" : index === done ? "next" : "todo",
  );
}

export function chapter(input: Partial<PathChapter> & { title: string }): PathChapter {
  return {
    cells: null,
    chapterId: uuid(`chapter-${input.title}`),
    closers: [],
    far: false,
    key: uuid(`chapter-${input.title}`),
    lessonsDone: 0,
    lessonsTotal: 0,
    skillId: null,
    skills: [],
    state: "upcoming",
    subject: null,
    unitCall: null,
    writing: false,
    ...input,
  };
}

export function pathStage(input: Partial<PathStage> & { number: number }): PathStage {
  return {
    chapters: [],
    end: {
      kind: "trickster",
      planItemId: null,
      state: input.state === "done" ? "done" : "todo",
      stopKey: `boss:${input.number}`,
    },
    lessonsDone: 0,
    lessonsTotal: 0,
    state: "upcoming",
    ...input,
  };
}

export function pathPlan(input: { goalId: string; stages: PathStage[] }): PlanPathView {
  const total = input.stages.reduce((sum, item) => sum + item.lessonsTotal, 0);
  const studied = input.stages.reduce((sum, item) => sum + item.lessonsDone, 0);

  return {
    access: { mocksRequirePlus: false },
    areas: [],
    bases: null,
    changes: [],
    course: null,
    examChoices: [],
    examDate: null,
    examDocument: "notice",
    focusTest: null,
    goalId: input.goalId,
    keepsStudying: false,
    languageAim: null,
    next: null,
    notice: null,
    numbers: { known: 0, studied, total },
    ownLevel: null,
    pendingRedos: [],
    planId: uuid(`plan-${input.goalId}`),
    ready: true,
    skipped: { lessons: 0, rows: [] },
    stages: input.stages,
    state: null,
    steering: {
      difficultyBias: "standard",
      lessonsStudied: studied,
      mocks: null,
      practice: { amount: "usual", until: null },
      review: { off: false, until: null },
      skippedActivities: [],
    },
    writtenPractice: null,
  };
}

// ---------- Career goal (modules) ----------

/** Lessons each module teaches; the first is the three lessons of Today's first block. */
const CAREER_LESSONS = [3, 14, 18, 12, 12, 10, 9, 7];

/** Every lesson of the career plan. */
export const careerLessonTotal = () => CAREER_LESSONS.reduce((sum, lessons) => sum + lessons, 0);

type StudyChapter = { title: string; lessons: number };

function cutChapters(chapters: StudyChapter[]) {
  const items = chapters.map(({ title, lessons }) => ({
    chapterId: uuid(title),
    key: title,
    lessons,
    round: 0,
    skillId: null,
    status: "todo" as const,
    title,
  }));
  return cutLevel(items);
}

export function studyStages(chapters: StudyChapter[], language = false): PathStage[] {
  return cutChapters(chapters).map(({ blocks }, index) => {
    const grouped = Map.groupBy(
      blocks.flatMap((block) => block.items),
      (item) => item.title,
    );
    const parts = [...grouped].map(([title, rows], position) => {
      const lessonsTotal = rows.reduce((total, row) => total + row.lessons, 0);
      const current = index === 0 && position === 0;
      return chapter({
        cells: current ? cells(0, lessonsTotal) : null,
        lessonsTotal,
        state: current ? "current" : "upcoming",
        title,
      });
    });
    return pathStage({
      chapters: parts,
      end: {
        kind: getCloserKind({ calls: false, kind: language ? "checkpoint" : "boss" }),
        planItemId: null,
        state: "todo",
        stopKey: `${language ? "practice" : "boss"}:${index + 1}`,
      },
      lessonsTotal: parts.reduce((sum, part) => sum + part.lessonsTotal, 0),
      number: index + 1,
      state: index === 0 ? "current" : "upcoming",
    });
  });
}

export function careerChapters(lang: "en" | "pt") {
  return S(lang).career.modules.map(({ name }, position) => ({
    lessons: CAREER_LESSONS[position]!,
    title: name,
  }));
}

export function openingBlocks(chapters: StudyChapter[]) {
  return cutChapters(chapters)[0]!.blocks.map(({ items }) => ({
    lessons: items.reduce((sum, item) => sum + item.lessons, 0),
    title: items[0]!.title,
  }));
}

export function careerPlan(lang: "en" | "pt"): PlanPathView {
  return pathPlan({ goalId: CAREER_GOAL_ID, stages: studyStages(careerChapters(lang)) });
}

export function careerSyllabus(lang: "en" | "pt"): SyllabusView {
  const career = S(lang).career;

  const subjects: SyllabusSubject[] = career.modules.map((module, position) => {
    const lessons = CAREER_LESSONS[position] ?? 8;

    return {
      areas: [module.name],
      chapters: [],
      covers: "covers" in module ? [...module.covers] : [],
      leftOut: [],
      displayWeight: null,
      group: null,
      imageUrl: null,
      key: slug(module.name),
      lessonsDone: 0,
      lessonsKnown: 0,
      lessonsTotal: lessons,
      mastery: null,
      matrix: [],
      name: module.name,
      notPlannedReason: null,
      preparation: null,
      questions: null,
      share: null,
      sharedWith: [],
      shortName: module.name,
      source: "plan",
      topicFrequencySource: null,
      topics: [],
      topicsKnown: null,
      topicsStudied: null,
    };
  });

  const total = subjects.reduce((sum, subject) => sum + subject.lessonsTotal, 0);

  return {
    courseWeights: null,
    examDocument: "notice",
    fromMaterial: false,
    goal: { displayName: career.title, id: CAREER_GOAL_ID, kind: "learn", title: career.title },
    kind: "modules",
    knownTopicsReturn: "practice",
    lessons: { done: 0, known: 0, total },
    noticeUrl: null,
    passMarks: null,
    questionsSource: null,
    sharedExams: [],
    subjects,
    topicCount: 0,
    topicsMapped: false,
    writtenPractice: null,
  };
}

// ---------- Learn goal (one course path) ----------

function learnPlan(lang: "en" | "pt"): PlanPathView {
  const learn = S(lang).learn;

  const stages = learn.chapters.map(([title, counts], position) => {
    const [done, total] = counts.split("/").map((part) => Number(part.trim())) as [number, number];
    const state = done >= total ? "done" : position === 1 ? "current" : "upcoming";

    return pathStage({
      chapters: [
        chapter({
          cells: state === "current" ? cells(done, total) : null,
          lessonsDone: done,
          lessonsTotal: total,
          state,
          title,
        }),
      ],
      lessonsDone: done,
      lessonsTotal: total,
      number: position + 1,
      state,
    });
  });

  return pathPlan({ goalId: LEARN_GOAL_ID, stages });
}

// ---------- Screen wiring ----------

export const ACTIVE_GOAL: ComponentProps<typeof JourneyScreen>["goalStatus"] = {
  activeGoals: null,
  limited: false,
  onSetStatus: async () => "saved",
  status: "active",
};

export const ACTIONS: ComponentProps<typeof JourneyScreen>["actions"] = {
  addBack: async () => null,
  adviseOnBases: async () => null,
  change: async () => null,
  chooseExamOption: async () => null,
  decide: async () => null,
  preview: async () => null,
};

const LINKS: JourneyLinks = {
  call: ({ blockId }) => `/call/${blockId}`,
  challenge: (id) => `/challenge/${id}`,
  chapter: (id) => `/content/chapters/${id}`,
  course: () => "/courses",
  exam: null,
  focusTest: "/focus-test",
  lessons: null,
  levelTest: "/level-test",
  mindMaps: null,
  mocks: null,
  placementTest: "/placement-test",
  subject: (key) => `/plan/${key}`,
};

type Preparation = Extract<JourneyStanding, { kind: "preparation" }>["preparation"];

/**
 * A goal's preparation as core measures it with no skill evidence yet, at the story's value when it
 * has one; the stage is core's for that value.
 */
export function preparationAt({ goalId, value }: { goalId: string; value?: number }): Preparation {
  const measured = measurePreparation({
    answers: [],
    asOf: new Date(`${TODAY}T12:00:00Z`),
    mocks: [],
    skills: [],
  });
  const at = value ?? measured.value;

  return {
    ...measured,
    areas: [],
    estimatedScore: null,
    goalId,
    skills: countSkillStates([]),
    stage: getPreparationStage({ components: measured.components, value: at }),
    value: at,
    weakestAreaId: null,
  };
}

/** A learner on the plan's first day. */
function standingFor(
  goalId: string,
  lessons: SyllabusView["lessons"] | null,
  topics: PlanTopics | null,
): JourneyStanding {
  return {
    forExam: false,
    kind: "preparation",
    lessons,
    preparation: preparationAt({ goalId }),
    stillNeeded: { areas: [], left: 0, rule: "solid" },
    topics,
  };
}

/**
 * Scrolls the page once it has drawn: `scroll=<px>`, or `at=modules|path` to put that section 16px
 * from the top (the same framing in every language). `inside=1` scrolls the open sheet instead.
 */
function useScrollParam(q: URLSearchParams) {
  useEffect(() => {
    const at = q.get("at");
    if (at) {
      const timer = setTimeout(() => {
        const slot = at === "modules" ? "syllabus" : "journey-path-list";
        const target = document.querySelector<HTMLElement>(`[data-slot=${slot}]`);
        const section = at === "modules" ? target : target?.closest("section");
        if (section) window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY - 16);
      }, 250);
      return () => clearTimeout(timer);
    }
    const scroll = Number(q.get("scroll") ?? 0);
    if (!scroll) return;
    const timer = setTimeout(() => {
      const sheet = document.querySelector<HTMLElement>("[data-slot=drawer-content]");
      if (q.get("inside") && sheet) sheet.scrollTop = scroll;
      else window.scrollTo(0, scroll);
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);
}

function TutorLink({
  children,
  href,
  className,
}: {
  children?: ReactNode;
  href: string;
  className?: string;
}) {
  return (
    <a className={className} href={href}>
      {children}
    </a>
  );
}

/** A pushed page under the Plan tab: no top bar, the tab bar stays. */
function PushedShell({ children }: { children: ReactNode }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <LearnShell className="overflow-x-clip">
        <LearnShellContent>
          <LearnShellMain>{children}</LearnShellMain>
          <LearnBottomNavigation
            activeTab="journey"
            buddy={ZU}
            missions={{ done: 1, total: 3 }}
            onSearch={() => {}}
          />
        </LearnShellContent>
      </LearnShell>
    </LearnProvider>
  );
}

function CareerModulePage({ lang }: { lang: "en" | "pt" }) {
  const syllabus = careerSyllabus(lang);
  // The module the film opens: one the learner hasn't reached, with what it covers.
  const subject = syllabus.subjects.find((item) => item.covers.length > 0)!;
  const target = useMemo(
    () => ({ goalId: CAREER_GOAL_ID, kind: "subject" as const, subjectKey: subject.key }),
    [subject.key],
  );
  const tutor = useMemo(
    () => ({
      buddy: ZU,
      canAsk: true,
      connection: { apiUrl: "/__no-tutor", getHeaders: async () => ({}) },
      navigation: {
        linkComponent: TutorLink,
        loginHref: "/login",
        subscriptionHref: "/subscription",
      },
    }),
    [],
  );

  return (
    <PushedShell>
      <AskTutorScope isModule={namesModules(syllabus.goal.kind)} target={target} tutor={tutor}>
        <SubjectScreen
          actions={{ restore: async () => true, setWrittenCadence: async () => true }}
          ask={<AskTutorEntry size="task" />}
          hrefs={{
            back: "/plan",
            chapter: (id) => `/content/chapters/${id}`,
            essay: (id) => `/essay/${id}`,
          }}
          subject={subject}
          syllabus={syllabus}
        />
      </AskTutorScope>
    </PushedShell>
  );
}

function CareerPlan({ lang, q }: ViewProps) {
  const career = S(lang).career;
  const syllabus = careerSyllabus(lang);
  useScrollParam(q);

  return (
    <TabShell
      goal={{ daysLeft: null, displayName: career.title, id: CAREER_GOAL_ID, kind: "learn" }}
      tab="journey"
    >
      <JourneyScreen
        actions={ACTIONS}
        end={{ certificates: null, startNextLevel: async () => true }}
        goal={{ displayName: career.title, kind: "learn", timeZone: "America/Sao_Paulo" }}
        goalStatus={ACTIVE_GOAL}
        links={LINKS}
        outliningNext={false}
        plan={careerPlan(lang)}
        refresh={() => {}}
        shareHref="/plan-link/plan"
        standing={standingFor(CAREER_GOAL_ID, syllabus.lessons, getPlanTopics(syllabus))}
        syllabus={toSyllabusSection(syllabus)}
        tutor={{ buddy: ZU, href: "/buddy" }}
      />
    </TabShell>
  );
}

function PlanCareerView(props: ViewProps) {
  if (props.state === "module") return <CareerModulePage lang={props.lang} />;
  return <CareerPlan {...props} />;
}

function PlanLearnView({ lang, q, state }: ViewProps) {
  const learn = S(lang).learn;
  useScrollParam(q);
  useScript(async () => {
    if (state !== "adjust") return;
    await waitFor(() => document.querySelector("[data-slot=drawer-popup]"));
    await pause(300);
    dropFocusRing();
  });

  return (
    <TabShell
      goal={{ daysLeft: null, displayName: learn.title, id: LEARN_GOAL_ID, kind: "learn" }}
      tab="journey"
    >
      <JourneyScreen
        actions={ACTIONS}
        end={{ certificates: null, startNextLevel: async () => true }}
        goal={{ displayName: learn.title, kind: "learn", timeZone: "America/Sao_Paulo" }}
        goalStatus={ACTIVE_GOAL}
        links={LINKS}
        openAdjust={state === "adjust"}
        outliningNext={false}
        plan={learnPlan(lang)}
        refresh={() => {}}
        shareHref="/plan-link/plan"
        standing={standingFor(LEARN_GOAL_ID, { done: 4, known: 0, total: 19 }, null)}
        syllabus={null}
        tutor={{ buddy: ZU, href: "/buddy" }}
      />
    </TabShell>
  );
}

/** Waits for an element, then runs a step; steps run in order, as a learner's taps would. */
function waitFor<T extends Element>(find: () => T | null | undefined, timeout = 3000): Promise<T> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const found = find();
      if (found) return resolve(found);
      if (Date.now() - started > timeout) return reject(new Error("waitFor timed out"));
      setTimeout(tick, 50);
    };
    tick();
  });
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A tap leaves no focus ring: drop the one programmatic focus draws. */
function dropFocusRing() {
  (document.activeElement as HTMLElement | null)?.blur?.();
}

function useScript(script: () => Promise<void>) {
  useEffect(() => {
    void script()
      .catch((error) => console.error(error))
      .finally(() => {
        window.__scripted = true;
      });
  }, []);
}

export const views: Record<string, (p: ViewProps) => React.ReactNode> = {
  "plan-career": PlanCareerView,
  "plan-learn": PlanLearnView,
};
