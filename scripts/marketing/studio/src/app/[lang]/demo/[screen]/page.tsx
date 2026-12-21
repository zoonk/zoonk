import { DemoPlan } from "@/components/demo/demo-plan";
import { getMarketingName } from "@/components/marketing/marketing-names";
import { getAppLocale } from "@/i18n/locale";
import { getMarketingHref } from "@/lib/public/marketing-pages";
import { LearnerClockProvider } from "@zoonk/learn/_utils/learner-clock";
import { getExtracted } from "next-intl/server";
import { DemoCall } from "../../../../demo/demo-call";
import { DemoCertificatePage } from "../../../../demo/demo-certificate";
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
import {
  DemoCriterion,
  DemoWritingCriterion,
  DemoWritingResult,
} from "../../../../demo/demo-writing";
import { DEMO_SCREENS, isDemoScreen } from "../../../../demo/screens";

type Props = { params: Promise<{ screen: string }> };

function DemoContent({
  back,
  language,
  story,
}: {
  back: string;
  language: string;
  story: DemoStory;
}) {
  switch (story.kind) {
    case "call":
      return <DemoCall back={back} call={story.call} />;
    case "certificate":
      return <DemoCertificatePage facts={story.facts} />;
    case "criterion":
      return <DemoCriterion card={story.card} />;
    case "duel":
      return <DemoDuel back={back} duel={story.duel} />;
    case "lesson":
      return (
        <DemoLesson
          answered={story.answered}
          finished={story.finished}
          back={back}
          language={language}
          lesson={story.lesson}
          tutor={story.tutor}
        />
      );
    case "level":
      return <DemoLevel level={story.level} />;
    case "memory":
      return <DemoMemory memory={story.memory} />;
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
      return <DemoPlan today={story.today} />;
    case "planPath":
      return <DemoPlanPath goal={story.path.goal} plan={story.path.plan} />;
    case "reminders":
      return <DemoReminders reminder={story.reminder} />;
    case "testOut":
      return <DemoTestOut testOut={story.testOut} />;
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

/** Screens that write dates relative to today, which a prerender can't know, draw on the device. */
const ON_DEVICE: ReadonlySet<DemoStory["kind"]> = new Set([
  "certificate",
  "memory",
  "mindMaps",
  "tutor",
  "understood",
]);

/** Screens that bring their own bar and ✕, as the product draws them. */
const FULL_SCREEN: ReadonlySet<DemoStory["kind"]> = new Set(["call", "duel", "lesson", "notebook"]);

export default async function Demo({ params }: Props) {
  const { screen } = await params;

  if (!isDemoScreen(screen)) {
    throw new Error("Unknown studio screen");
  }

  const origin = DEMO_SCREENS[screen];

  const [t, tApp, locale, story, page] = await Promise.all([
    getExtracted("marketing"),
    getExtracted(),
    getAppLocale(),
    getDemoStory(screen),
    getMarketingName(origin),
  ]);

  const back = getMarketingHref(origin);

  // A screen with no title in the prerender, drawn on the device or untitled, gets one out of sight.
  const headings: Partial<Record<DemoStory["kind"], string>> = {
    certificate: t({
      description: "The title of a page showing an example certificate, read by screen readers.",
      message: "An example certificate",
    }),
    lesson: story.kind === "lesson" ? story.lesson.title : undefined,
    mindMaps: page.name,
    mockReview: page.name,
    planPath: page.name,
    reminders: page.name,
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
    writingCriterion: page.name,
  };

  return (
    <DemoHost
      back={back}
      backLabel={t({
        description:
          "Read aloud for the ✕ that leaves an example of the app and goes back to the page {page}.",
        message: "Back to {page}",
        values: { page: page.name },
      })}
      fullScreen={FULL_SCREEN.has(story.kind)}
      heading={headings[story.kind]}
      title={story.kind === "memory" ? tApp("Memory") : undefined}
    >
      {ON_DEVICE.has(story.kind) ? (
        <OnDevice>
          <DemoContent back={back} language={locale} story={story} />
        </OnDevice>
      ) : (
        <DemoContent back={back} language={locale} story={story} />
      )}
    </DemoHost>
  );
}
