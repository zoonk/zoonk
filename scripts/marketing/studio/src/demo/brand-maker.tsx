"use client";

import {
  type DraftPicture,
  type DraftScreen,
  type LessonDraft,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type DraftNumbers } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { type CoverChoice, OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-drawings";
import { type PageLessonActions } from "@zoonk/editor/page-lesson/page-lesson-actions";
import { PageLessonEditor } from "@zoonk/editor/page-lesson/page-lesson-editor";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { UntrackedLearnProvider } from "@zoonk/learn/learn-provider";
import { BackLink } from "@zoonk/ui/components/page-top";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useExtracted } from "next-intl";
import { BrandScreen, DashboardFrame } from "./brand-frame";
import {
  type CompanyLessonStory,
  type LessonScreen,
  useIcedCoffeeLesson,
  useRemindersLesson,
} from "./company-lessons";
import { toDrawing } from "./lesson-drawing";
import { type StandIn } from "./stand-ins";

const DRAFT_ID = "00000000-0000-4000-8000-0000000000c0";

const refuse = () => Promise.resolve({ status: "invalid" as const });

const ACTIONS: PageLessonActions = {
  attach: () => Promise.resolve({ status: "failed" }),
  finish: refuse,
  listDrawings: () => Promise.resolve([]),
  publish: refuse,
  save: refuse,
  undo: refuse,
};

function toId(kind: "picture" | "screen", index: number) {
  return `00000000-0000-4000-${kind === "picture" ? "a" : "b"}000-${String(index).padStart(12, "0")}`;
}

function toDraftScreen(screen: LessonScreen, index: number): DraftScreen {
  if (screen.kind !== "picture") {
    throw new Error("The editor's scenes show pictures");
  }

  return {
    alt: screen.alt,
    frame: screen.frame ?? null,
    id: toId("screen", index),
    pictureId: toId("picture", index),
    ring: screen.ring ?? null,
    text: screen.text,
    type: "picture",
  };
}

function toDraftPicture(screen: LessonScreen, index: number): DraftPicture[] {
  return screen.kind === "compare"
    ? []
    : [{ ...screen.picture, clip: null, id: toId("picture", index) }];
}

function toDraft(
  { screens, title }: CompanyLessonStory,
  { cover, language }: { cover: CoverChoice; language: string },
): LessonDraft {
  return {
    action: { label: "", url: "" },
    cover,
    kind: "howTo",
    language,
    problemId: null,
    productId: null,
    screens: screens.map((screen, index) => toDraftScreen(screen, index)),
    title,
  };
}

type Reached = { people: number };

type MakerProps = {
  at: number;
  cover?: CoverChoice;
  reached?: readonly Reached[];
  story: CompanyLessonStory;
};

function toNumbers(reached: readonly Reached[]): DraftNumbers {
  return {
    opened: reached[0]?.people ?? 0,
    reached: Object.fromEntries(
      reached.map(({ people }, index) => [toId("screen", index), people]),
    ),
    wentOn: reached.at(-1)?.people ?? 0,
  };
}

function Maker({ at, cover = OWN_PICTURE, reached, story }: MakerProps) {
  const language = useAppLocale();
  const drawing = toDrawing(cover === OWN_PICTURE ? undefined : cover);

  // The editor opens where this tab left it.
  useFirstValue(() => tabStorage.set(`page-lesson-place:${DRAFT_ID}`, toId("screen", at)));

  return (
    <PageLessonEditor
      actions={ACTIONS}
      lesson={{
        canEdit: true,
        course: null,
        draft: toDraft(story, { cover, language }),
        drawing: drawing && cover !== OWN_PICTURE ? { drawing, name: cover } : null,
        history: [],
        id: DRAFT_ID,
        isEdited: false,
        isTranslation: false,
        numbers: reached ? toNumbers(reached) : null,
        pictures: story.screens.flatMap((screen, index) => toDraftPicture(screen, index)),
        place: 1,
      }}
      onChanged={() => null}
      onPublished={() => null}
      onTry={() => null}
    />
  );
}

function MakerPage({ company, ...props }: MakerProps & { company: StandIn }) {
  const t = useExtracted("brandDemo");
  const isMounted = useIsMounted();

  return (
    <DashboardFrame company={company} current="lessons" isTask>
      <div className="flex flex-col items-start">
        <BackLink aria-label={t("Lessons")} href="#">
          {t("Lessons")}
        </BackLink>
      </div>
      <div className="-mt-4 flex min-h-0 flex-1 flex-col justify-between">
        <UntrackedLearnProvider>{isMounted && <Maker {...props} />}</UntrackedLearnProvider>
      </div>
    </DashboardFrame>
  );
}

const RINGED_ROW = 1;

export function MakerScreen() {
  return <MakerPage at={RINGED_ROW} company="booking" cover="bell" story={useRemindersLesson()} />;
}

export function DraftScreenPage() {
  return <MakerPage at={RINGED_ROW} company="roastery" story={useIcedCoffeeLesson()} />;
}

const REACHED = [
  { people: 412 },
  { people: 388 },
  { people: 291 },
  { people: 279 },
  { people: 266 },
];

const WHERE_THEY_STOP = 2;

export function NumbersScreen() {
  return (
    <MakerPage
      at={WHERE_THEY_STOP}
      company="booking"
      cover="bell"
      reached={REACHED}
      story={useRemindersLesson()}
    />
  );
}

const ADDRESS = "yourbooking.zoonk.app/lessons/remind";

export function PublishedScreen() {
  const t = useExtracted("brandDemo");

  return (
    <BrandScreen>
      <main className="flex flex-col items-center gap-6 px-6 py-8 text-center">
        <h1 className="text-title">{t("It’s on your page")}</h1>
        <QrCode
          className="size-56 rounded-xl"
          label={t("Scan to open the lesson")}
          url="https://brands.zoonk.com"
        />
        <p className="font-mono text-sm break-all">{ADDRESS}</p>
      </main>
    </BrandScreen>
  );
}
