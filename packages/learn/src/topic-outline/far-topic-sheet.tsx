"use client";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { Spinner } from "@zoonk/ui/components/spinner";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactElement, type ReactNode, useRef, useState } from "react";
import { EnterButton } from "../_components/enter-button";
import { OutlineLimitNotice, useLiveLimit } from "../_components/help-limit-notice";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { StatusRegion } from "../_components/status-region";
import { useHeldSlot } from "../_utils/use-held-slot";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { type TopicOutlineActions } from "./topic-outline-actions";
import { useFarTopicLine } from "./use-far-topic-line";
import { type TopicOutlineShown, useTopicOutline } from "./use-topic-outline";

const TEXT_CLASS = "text-muted-foreground text-sm";

function useStateCopy(shown: TopicOutlineShown): { action: string | null; message: string } {
  const t = useExtracted();

  if (shown === "writing") {
    return { action: null, message: t("Getting your lessons ready…") };
  }

  if (shown === "unreachable") {
    return {
      action: t("Try again"),
      message: t("We couldn't reach the server. Check your connection."),
    };
  }

  if (shown === "unavailable") {
    return { action: null, message: t("This topic has no more lessons to get ready.") };
  }

  return {
    action: t("Get them ready"),
    message: t("Getting these lessons ready takes about half a minute."),
  };
}

function OutlineChapters({
  chapterHref,
  chapters,
}: {
  chapterHref: (chapterId: string) => string;
  chapters: { chapterId: string; title: string }[];
}) {
  return (
    <ListGroup>
      {chapters.map((chapter) => (
        <ListRowLink href={chapterHref(chapter.chapterId)} key={chapter.chapterId}>
          <ListRowLeading>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{chapter.title}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

function FarTopicBody({
  chapterHref,
  outline,
}: {
  chapterHref: (chapterId: string) => string;
  outline: ReturnType<typeof useTopicOutline>;
}) {
  const routes = useLearnRoutes();
  const { chapters, isPending, request, retry, shown } = outline;
  const limit = useLiveLimit(outline.limit);
  const slot = useHeldSlot<HTMLDivElement>(limit !== null && !isPending);
  const copy = useStateCopy(shown);

  if (shown === "loading") {
    return <Spinner className="text-muted-foreground mx-auto my-6 size-5" />;
  }

  if (shown === "ready" && chapters.length > 0) {
    return <OutlineChapters chapterHref={chapterHref} chapters={chapters} />;
  }

  const isCapped = limit !== null && limit.status !== "slowDown";
  const isFailure = shown === "unreachable";

  return (
    <div className="flex flex-col gap-4" data-slot="far-topic" ref={slot}>
      {!isCapped && (
        <div className="flex items-start gap-3" role={shown === "writing" ? "status" : undefined}>
          {shown === "writing" && (
            <Spinner aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />
          )}
          <p className={TEXT_CLASS}>{copy.message}</p>
        </div>
      )}

      {copy.action && (
        <EnterButton
          busy={isPending}
          disabled={isCapped}
          onClick={isFailure ? retry : request}
          size="lg"
        >
          {copy.action}
        </EnterButton>
      )}

      <StatusRegion>
        {limit && !isPending && (
          <OutlineLimitNotice limit={limit} linkComponent={LearnLink} routes={routes} />
        )}
      </StatusRegion>
    </div>
  );
}

/** How many lessons it will have goes under its title until the outline says it has none to get ready. */
function FarTopicPanel({
  actions,
  chapterHref,
  lessons,
  onLanded,
  open,
  skillId,
  title,
}: {
  actions: TopicOutlineActions;
  chapterHref: (chapterId: string) => string;
  lessons: number | null;
  onLanded: () => void;
  open: boolean;
  skillId: string;
  title: string;
}) {
  const t = useExtracted();
  const line = useFarTopicLine();
  const outline = useTopicOutline({ actions, onLanded, open, skillId });
  const ready = outline.shown === "ready" && outline.chapters.length > 0;

  const description = ready ? t("Your lessons") : line(lessons);

  return (
    <>
      <SheetHeader className="max-h-1/2 shrink-0 items-stretch">
        <div className="flex min-h-0 min-w-0 flex-col gap-1 overflow-y-auto wrap-anywhere">
          <DrawerTitle>{title}</DrawerTitle>
          {description && outline.shown !== "unavailable" && (
            <DrawerDescription>{description}</DrawerDescription>
          )}
        </div>
      </SheetHeader>

      <DrawerContent className="pt-2">
        <StatusRegion className="text-sm font-medium">{ready && t("Ready to start")}</StatusRegion>
        <FarTopicBody chapterHref={chapterHref} outline={outline} />
      </DrawerContent>
    </>
  );
}

/**
 * The page is read again only when the sheet closes after the lessons landed: read while open, the
 * plan could take away the row the sheet opened from.
 */
export function FarTopicSheet({
  actions,
  chapterHref,
  children,
  lessons,
  skillId,
  title,
  trigger,
}: {
  actions: TopicOutlineActions;
  chapterHref: (chapterId: string) => string;
  children: ReactNode;
  lessons: number | null;
  skillId: string;
  title: string;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const landed = useRef(false);

  const changeOpen = (next: boolean) => {
    setOpen(next);

    if (!next && landed.current) {
      landed.current = false;
      actions.refresh();
    }
  };

  return (
    <Drawer onOpenChange={changeOpen} open={open}>
      <DrawerTrigger render={trigger}>{children}</DrawerTrigger>

      <DrawerPopup className="h-80">
        <FarTopicPanel
          actions={actions}
          chapterHref={chapterHref}
          lessons={lessons}
          onLanded={() => {
            landed.current = true;
          }}
          open={open}
          skillId={skillId}
          title={title}
        />
      </DrawerPopup>
    </Drawer>
  );
}
