import { DemoPlan } from "@/components/demo/demo-plan";
import { LearnerClockProvider } from "@zoonk/learn/_utils/learner-clock";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { BRAND_SCREENS } from "../../../../demo/brand-demo";
import { DemoCall } from "../../../../demo/demo-call";
import { DemoCertificatePage } from "../../../../demo/demo-certificate";
import { getExampleLearnerName } from "../../../../demo/demo-certificate-story";
import { DemoDrawing } from "../../../../demo/demo-drawings";
import { DemoDuel } from "../../../../demo/demo-duel";
import { DemoHost, OnDevice } from "../../../../demo/demo-host";
import { DemoLesson } from "../../../../demo/demo-lesson";
import { DemoMindMaps } from "../../../../demo/demo-mind-maps";
import { DemoPlanPath } from "../../../../demo/demo-plan-path";
import { DemoLevel, DemoMockReview, DemoTestOut } from "../../../../demo/demo-practice";
import { DemoMockResult } from "../../../../demo/demo-screens";
import { type DemoStory, getDemoStory } from "../../../../demo/demo-stories";
import { DemoNotebook, DemoReminders, DemoUnderstood } from "../../../../demo/demo-study";
import { DEMO_NOTEBOOK_CLOCK } from "../../../../demo/demo-study-story";
import { DemoMemory, DemoTutor } from "../../../../demo/demo-tutor";
import { findDemoDrawing } from "../../../../demo/demo-wordless";
import {
  DemoCriterion,
  DemoWritingCriterion,
  DemoWritingResult,
} from "../../../../demo/demo-writing";
import { PERSON_SCREENS } from "../../../../demo/person-screens";
import { SCHOOL_SCREENS } from "../../../../demo/school-demo";
import { isDemoScreen } from "../../../../demo/screens";
import { TEAM_SCREENS } from "../../../../demo/team-demo";

type Props = { params: Promise<{ screen: string }> };

function DemoContent({ language, story }: { language: string; story: DemoStory }) {
  switch (story.kind) {
    case "call":
      return <DemoCall back="#" call={story.call} />;
    case "certificate":
      return <DemoCertificatePage facts={story.facts} />;
    case "criterion":
      return <DemoCriterion card={story.card} />;
    case "duel":
      return <DemoDuel back="#" duel={story.duel} />;
    case "lesson":
      return (
        <DemoLesson
          answered={story.answered}
          back="#"
          language={language}
          lesson={story.lesson}
          tutor={story.tutor}
        />
      );
    case "level":
      return <DemoLevel back="#" level={story.level} />;
    case "memory":
      return <DemoMemory aboutYou={story.aboutYou} />;
    case "mindMaps":
      return <DemoMindMaps mindMaps={story.mindMaps} />;
    case "mock":
      return <DemoMockResult mock={story.mock} />;
    case "mockReview":
      return <DemoMockReview review={story.review} />;
    case "notebook":
      return (
        <LearnerClockProvider clock={Promise.resolve(DEMO_NOTEBOOK_CLOCK)}>
          <DemoNotebook notebook={story.notebook} />
        </LearnerClockProvider>
      );
    case "plan":
      return <DemoPlan learn={story.learn} />;
    case "planPath":
      return <DemoPlanPath stages={story.stages} />;
    case "reminders":
      return <DemoReminders reminder={story.reminder} />;
    case "testOut":
      return <DemoTestOut back="#" testOut={story.testOut} />;
    case "tutor":
      return <DemoTutor tutor={story.tutor} />;
    case "understood":
      return <DemoUnderstood understood={story.understood} />;
    case "writing":
      return <DemoWritingResult writing={story.writing} />;
    case "writingCriterion":
      return <DemoWritingCriterion grade={story.grade} />;
    default:
      return null;
  }
}

const ON_DEVICE: ReadonlySet<DemoStory["kind"]> = new Set([
  "certificate",
  "memory",
  "mindMaps",
  "tutor",
  "understood",
]);

/** Screens that bring their own bar and ✕, as the product draws them. */
const FULL_SCREEN: ReadonlySet<DemoStory["kind"]> = new Set([
  "call",
  "duel",
  "lesson",
  "level",
  "notebook",
  "testOut",
]);

export default async function Demo({ params }: Props) {
  const { screen } = await params;
  const DrawnScreen = BRAND_SCREENS[screen] ?? SCHOOL_SCREENS[screen] ?? TEAM_SCREENS[screen];

  if (DrawnScreen) {
    return <DrawnScreen />;
  }

  const PersonScreen = PERSON_SCREENS[screen];

  if (PersonScreen) {
    return <PersonScreen name={await getExampleLearnerName()} />;
  }

  const drawing = findDemoDrawing(screen);

  if (drawing) {
    return <DemoDrawing {...drawing} />;
  }

  if (!isDemoScreen(screen)) {
    throw new Error("Unknown studio screen");
  }

  const [t, tApp, locale, story] = await Promise.all([
    getExtracted("marketing"),
    getExtracted(),
    getAppLocale(),
    getDemoStory(screen),
  ]);

  // A screen with no title in the prerender, drawn on the device or untitled, gets one out of sight.
  const headings: Partial<Record<DemoStory["kind"], string>> = {
    certificate: t({
      description: "The title of a page showing an example certificate, read by screen readers.",
      message: "An example certificate",
    }),
    lesson: story.kind === "lesson" ? story.lesson.title : undefined,
    tutor: t({
      description:
        "The title of a page showing an example conversation with the study buddy, read by screen readers.",
      message: "A conversation with your buddy",
    }),
    understood: t({
      description:
        "The title of a page showing what Zoonk read from an example file someone attached, read by screen readers.",
      message: "What we understood from your file",
    }),
  };

  return (
    <DemoHost
      fullScreen={FULL_SCREEN.has(story.kind)}
      heading={headings[story.kind]}
      title={story.kind === "memory" ? tApp("About you") : undefined}
    >
      {ON_DEVICE.has(story.kind) ? (
        <OnDevice>
          <DemoContent language={locale} story={story} />
        </OnDevice>
      ) : (
        <DemoContent language={locale} story={story} />
      )}
    </DemoHost>
  );
}
