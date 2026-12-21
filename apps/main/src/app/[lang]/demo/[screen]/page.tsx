import { DemoCall } from "@/components/demo/demo-call";
import { DemoCertificatePage } from "@/components/demo/demo-certificate";
import { DemoDuel } from "@/components/demo/demo-duel";
import { DemoHost, OnDevice } from "@/components/demo/demo-host";
import { DemoMindMaps } from "@/components/demo/demo-mind-maps";
import { DemoPlan } from "@/components/demo/demo-plan";
import { DemoPlanPath } from "@/components/demo/demo-plan-path";
import { DemoLevel, DemoMockReview, DemoTestOut } from "@/components/demo/demo-practice";
import { DemoMockResult } from "@/components/demo/demo-screens";
import { DemoSketch } from "@/components/demo/demo-sketch";
import { type DemoStory, getDemoStory } from "@/components/demo/demo-stories";
import { DemoNotebook, DemoReminders, DemoUnderstood } from "@/components/demo/demo-study";
import { DEMO_NOTEBOOK_CLOCK } from "@/components/demo/demo-study-story";
import { DemoMemory, DemoTutor } from "@/components/demo/demo-tutor";
import {
  DemoCriterion,
  DemoWritingCriterion,
  DemoWritingResult,
} from "@/components/demo/demo-writing";
import { DemoLesson } from "@/components/demo/lazy-demo-lesson";
import { NotFoundPage, getNotFoundMetadata } from "@/components/errors/not-found-page";
import { getMarketingName } from "@/components/marketing/marketing-names";
import { PublicNotFound } from "@/components/public/public-not-found";
import { getAppLocale } from "@/i18n/locale";
import { DEMO_SCREENS, DEMO_SCREEN_IDS, isDemoScreen } from "@/lib/public/demo-screens";
import { getMarketingHref } from "@/lib/public/marketing-pages";
import { LearnerClockProvider } from "@zoonk/learn/_utils/learner-clock";
import { RecordingResult } from "@zoonk/player/activities/speak/speak-panes";
import { getEnvironment } from "@zoonk/utils/environment";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { NotFoundFrame } from "./not-found-frame";

type Props = PageProps<"/[lang]/demo/[screen]">;

/** Wait for a complete static screen on its first request, including a real 404 for unknown screens. */
export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  // Marketing pages use captured stills. Only the E2E build needs to validate every screen up front.
  const screens = getEnvironment() === "e2e" ? DEMO_SCREEN_IDS : DEMO_SCREEN_IDS.slice(0, 1);
  return screens.map((screen) => ({ screen }));
}

/** An example of the product, not a page to find: kept out of search and the sitemap. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { screen } = await params;
  return isDemoScreen(screen) ? { robots: { follow: false, index: false } } : getNotFoundMetadata();
}

/** Screens that write dates relative to today, which a prerender can't know, draw on the device. */
const ON_DEVICE = [
  "certificate",
  "memory",
  "mindMaps",
  "tutor",
  "understood",
] as const satisfies readonly DemoStory["kind"][];

type DeviceStory = Extract<DemoStory, { kind: (typeof ON_DEVICE)[number] }>;

function onDevice(story: DemoStory): story is DeviceStory {
  return ON_DEVICE.some((kind) => kind === story.kind);
}

function DeviceContent({ story }: { story: DeviceStory }) {
  switch (story.kind) {
    case "certificate":
      return <DemoCertificatePage facts={story.facts} />;
    case "memory":
      return <DemoMemory memory={story.memory} />;
    case "mindMaps":
      return <DemoMindMaps mindMaps={story.mindMaps} />;
    case "tutor":
      return <DemoTutor tutor={story.tutor} />;
    case "understood":
      return <DemoUnderstood understood={story.understood} />;
    default:
      return null;
  }
}

function DemoContent({
  back,
  language,
  story,
}: {
  back: string;
  language: string;
  story: Exclude<DemoStory, DeviceStory>;
}) {
  switch (story.kind) {
    case "call":
      return <DemoCall back={back} call={story.call} />;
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
      return <DemoLevel back={back} level={story.level} />;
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
      return <DemoTestOut back={back} testOut={story.testOut} />;
    case "writing":
      return <DemoWritingResult writing={story.writing} />;
    case "writingCriterion":
      return <DemoWritingCriterion grade={story.grade} />;
    case "sketch":
      return <DemoSketch />;
    case "speech":
      return (
        <div className="flex flex-col gap-4 pt-4" data-slot="demo-recording">
          <RecordingResult heard={story.speech} sample={story.speech.transcript} />
        </div>
      );
    default:
      return null;
  }
}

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

  if (!isDemoScreen(screen)) {
    return (
      <NotFoundPage>
        <NotFoundFrame>
          <PublicNotFound />
        </NotFoundFrame>
      </NotFoundPage>
    );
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
    sketch: page.name,
    speech: page.name,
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
      {onDevice(story) ? (
        <OnDevice>
          <DeviceContent story={story} />
        </OnDevice>
      ) : (
        <DemoContent back={back} language={locale} story={story} />
      )}
    </DemoHost>
  );
}
