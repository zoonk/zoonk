"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { type OwnShare } from "@zoonk/core/people/share/contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import {
  ArrowUpDownIcon,
  FileTextIcon,
  IdCardLanyardIcon,
  LockIcon,
  PencilIcon,
  ShareIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useSelectedLayoutSegments } from "next/navigation";
import { useState } from "react";
import { Link } from "../../i18n/navigation";
import { PERSON_TABS } from "../person-tab-list";
import { PersonTabs } from "../person-tabs";
import { CvReading } from "./cv-reading";
import { CvSheet } from "./cv-sheet";
import { DetailsSheet } from "./details-sheet";
import { OrderSheet } from "./order-sheet";
import { OwnHeader } from "./own-header";
import { OwnPageProvider, useOwnPage } from "./own-page-context";
import { type SortedSection } from "./page-edits";
import { PhotoSheet } from "./photo-sheet";
import { PublishSheet } from "./publish-sheet";
import { RemovedNotice, ReviewButton } from "./removed-page";
import { RoleSheet } from "./role-sheet";
import { ShareSheet } from "./share-sheet";
import { UnpublishDialog } from "./unpublish-dialog";
import { useAskedStep } from "./use-asked-step";
import { useCvImport } from "./use-cv-import";
import { useFileDrop } from "./use-file-drop";
import { useOwnAddress } from "./use-own-address";

type Opened = "cv" | "details" | "order" | "photo" | "publish" | "share" | "unpublish" | "work";

const SORTED: readonly SortedSection[] = ["interests", "projects", "skills"];

function useOpenSection(): SortedSection | null {
  const segments = useSelectedLayoutSegments();
  return SORTED.find((section) => segments.includes(section)) ?? null;
}

function OwnMenu({ onOpen }: { onOpen: (opened: Opened) => void }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const section = useOpenSection();

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem onClick={() => onOpen("cv")}>
        <FileTextIcon aria-hidden="true" />
        {t({
          description: "Fills somebody's page from their CV. A button.",
          message: "Add your CV",
        })}
      </DropdownMenuItem>
      {section && page[section].length > 1 && (
        <DropdownMenuItem onClick={() => onOpen("order")}>
          <ArrowUpDownIcon aria-hidden="true" />
          {t({
            description: "Over a list somebody puts in the order they want.",
            message: "Change the order",
          })}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem render={<Link href="/profile" />}>
        <IdCardLanyardIcon aria-hidden="true" />
        {t({
          description: "Opens the settings where somebody changes both.",
          message: "Name and username",
        })}
      </DropdownMenuItem>
      {page.state === "public" && (
        <DropdownMenuItem onClick={() => onOpen("unpublish")}>
          <LockIcon aria-hidden="true" />
          {t({
            description: "Takes somebody's own page back from others.",
            message: "Make it private",
          })}
        </DropdownMenuItem>
      )}
    </TaskHeaderMenu>
  );
}

function OwnBar({
  isEmpty,
  onOpen,
  page: { isReviewAsked, state },
}: {
  isEmpty: boolean;
  onOpen: (opened: Opened) => void;
  page: Pick<OwnPage, "isReviewAsked" | "state">;
}) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        {state === "removed" ? (
          <ReviewButton isReviewAsked={isReviewAsked} />
        ) : (
          <EnterButton
            className="grow lg:grow-0"
            onClick={() => onOpen(isEmpty ? "cv" : "publish")}
            size="lg"
          >
            {isEmpty
              ? t({
                  description: "Fills somebody's page from their CV. A button.",
                  message: "Add your CV",
                })
              : t({
                  description: "Makes somebody's own page public. A button.",
                  message: "Publish",
                })}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

/** One at a time, over whichever tab is open. */
function OpenedSheet({
  onCv,
  onOpen,
  opened,
  section,
  share,
}: {
  onCv: (file: File) => void;
  onOpen: (opened: Opened | null) => void;
  opened: Opened;
  section: SortedSection | null;
  share: OwnShare | null;
}) {
  const close = () => onOpen(null);

  switch (opened) {
    case "cv":
      return <CvSheet onClose={close} onFile={onCv} />;
    case "details":
      return <DetailsSheet onClose={close} onPhoto={() => onOpen("photo")} />;
    case "order":
      return section && <OrderSheet onClose={close} section={section} />;
    case "photo":
      return <PhotoSheet onClose={close} />;
    case "publish":
      return (
        <PublishSheet
          onClose={close}
          onFix={() => onOpen("details")}
          onPublished={() => onOpen("share")}
        />
      );
    case "share":
      return share && <ShareSheet onClose={close} share={share} />;
    case "unpublish":
      return <UnpublishDialog onClose={close} />;
    case "work":
      return <RoleSheet edited={{ kind: "work", place: null, role: null }} onClose={close} />;
    default:
      return opened satisfies never;
  }
}

function DropHere() {
  const t = useExtracted();

  return (
    <div className="border-ring bg-background/90 pointer-events-none fixed inset-4 z-50 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed">
      <FileTextIcon aria-hidden="true" className="text-muted-foreground size-8" />
      <span className="text-base font-semibold tracking-tight">
        {t({
          description: "Over somebody's own page while they hold a file over it.",
          message: "Drop your CV here",
        })}
      </span>
    </div>
  );
}

function OwnActions({ hasShare, onOpen }: { hasShare: boolean; onOpen: (opened: Opened) => void }) {
  const t = useExtracted();

  return (
    <>
      <Button
        icon={<PencilIcon aria-hidden="true" />}
        onClick={() => onOpen("details")}
        size="bar"
        variant="outline"
      >
        {t("Edit")}
      </Button>
      {hasShare && (
        <Button icon={<ShareIcon aria-hidden="true" />} onClick={() => onOpen("share")} size="bar">
          {t("Share")}
        </Button>
      )}
      <OwnMenu onOpen={onOpen} />
    </>
  );
}

/** Nothing they wrote or chose to show, so what they learned here counts once it's switched on. */
function isUnbegun({
  contact,
  experience,
  interests,
  line,
  links,
  photoState,
  place,
  projects,
  skills,
  state,
}: OwnPage): boolean {
  const isBegun =
    [contact, line, place].some((words) => words !== null) ||
    [experience, interests, links, projects].some((rows) => rows.length > 0) ||
    skills.some(({ isShown, isTyped }) => isShown || isTyped) ||
    photoState === "shown";

  return state === "private" && !isBegun;
}

function OwnScreen({ children, share }: { children: React.ReactNode; share: OwnShare | null }) {
  const { home, page } = useOwnPage();
  const [opened, setOpened] = useState<Opened | null>(null);
  const cv = useCvImport();
  const section = useOpenSection();
  const isBusy = cv.isUploading || cv.isReading;
  const goToOwnAddress = useOwnAddress(home);
  const isPublic = page.state === "public";

  const isEmpty = isUnbegun(page);

  useAskedStep((step) => {
    if (step !== "publish" || page.state === "private") {
      setOpened(step === "line" ? "details" : step);
    }
  });

  const open = (next: Opened | null) => {
    setOpened(next);

    if (next === null) {
      goToOwnAddress();
    }
  };

  const readCv = (file: File) => {
    setOpened(null);
    cv.read(file);
  };

  const isOver = useFileDrop({ isOn: isEmpty && !isBusy, onFile: readCv });

  return (
    <>
      <LearnPageBar back={{ href: "/today" }} title={page.name}>
        <OwnActions hasShare={isPublic && share !== null} onOpen={setOpened} />
      </LearnPageBar>
      <Page className="gap-6" data-drop={isOver || undefined}>
        {page.state === "removed" && <RemovedNotice reason={page.removedReason} />}
        <OwnHeader onEdit={() => setOpened("details")} onPhoto={() => setOpened("photo")} />
        <PersonTabs
          counts={isEmpty && page.skills.length > 0 ? { skills: page.skills.length } : undefined}
          home={home}
          name={page.name}
          tabs={PERSON_TABS}
        />
        {isBusy && !section ? <CvReading cv={cv} /> : children}
        {!isPublic && !isBusy && <OwnBar isEmpty={isEmpty} onOpen={setOpened} page={page} />}
      </Page>
      {isOver && <DropHere />}
      {opened && (
        <OpenedSheet onCv={readCv} onOpen={open} opened={opened} section={section} share={share} />
      )}
    </>
  );
}

/** One's own page: the same page others see, where each thing opens to change it. */
export function OwnProfile({
  children,
  home,
  page,
  share,
}: {
  children: React.ReactNode;
  home: string;
  page: OwnPage;
  /** Null while nobody else can open the page. */
  share: OwnShare | null;
}) {
  return (
    <OwnPageProvider home={home} page={page}>
      <OwnScreen share={share}>{children}</OwnScreen>
    </OwnPageProvider>
  );
}
