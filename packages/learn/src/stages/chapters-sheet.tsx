"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChapterMark } from "../_components/chapter-mark";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIconLink,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { CourseReleaseLabel } from "../course/course-release-label";
import { usePlanScreen } from "../plan/plan-context";
import { useLessonCount } from "../plan/use-bases-texts";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { type PlanChapter } from "./plan-chapters";
import { type StagesLinks } from "./stages-links";

export function useChaptersTitle(): string {
  const t = useExtracted();
  const { kind } = usePlanScreen().goal;

  return kind === "language"
    ? t({
        description: "[course-units] The units of a language plan, listed in a sheet.",
        message: "Units",
      })
    : t({
        description: "[course-chapters] The chapters of a learning plan, listed in a sheet.",
        message: "Chapters",
      });
}

/** Core leaves the title empty for lessons being written in the goal's own course. */
function useChapterTitle() {
  const t = useExtracted();

  return (chapter: PlanChapter): string => {
    if (chapter.skills.length > 0) {
      return t(
        "{count, plural, one {# chapter you already know} other {# chapters you already know}}",
        { count: chapter.skills.length },
      );
    }

    return chapter.title || t("More lessons");
  };
}

/** Names under a fold, read and never tapped. */
function FoldedNames({ names }: { names: readonly string[] }) {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1 pb-2 pl-7 text-sm">
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}

function isKnown(chapter: PlanChapter): boolean {
  return chapter.skills.length > 0 || chapter.lessonsKnown === chapter.lessonsTotal;
}

function useChapterValue() {
  const t = useExtracted();
  const lessonCount = useLessonCount();

  return function chapterValue({ lessonsDone, lessonsTotal, state }: PlanChapter): string | null {
    if (state === "done") {
      return null;
    }

    return lessonsDone > 0
      ? t("{done, number} of {total, number}", { done: lessonsDone, total: lessonsTotal })
      : lessonCount(lessonsTotal);
  };
}

function ChapterContent({ chapter }: { chapter: PlanChapter }) {
  const title = useChapterTitle();
  const value = useChapterValue()(chapter);

  return (
    <>
      <ListRowLeading>
        <ChapterMark
          chapter={chapter}
          isNext={chapter.state === "current"}
          skipped={isKnown(chapter)}
        />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle
            className={cn("wrap-anywhere", chapter.state === "done" && "text-muted-foreground")}
          >
            {title(chapter)}
          </ListRowTitle>
        </ListRowContent>
        {value && <ListRowTrailing>{value}</ListRowTrailing>}
      </ListRowBody>
    </>
  );
}

/** A chapter opens its page; one whose lessons nobody outlined yet, the way to get them ready. */
function ChapterRow({ chapter, links }: { chapter: PlanChapter; links: StagesLinks }) {
  const title = useChapterTitle();
  const outlineActions = useTopicOutlineActions();

  if (chapter.chapterId) {
    return (
      <ListRowLink href={links.chapter(chapter.chapterId)}>
        <ChapterContent chapter={chapter} />
      </ListRowLink>
    );
  }

  if (chapter.skillId && outlineActions) {
    return (
      <FarTopicSheet
        actions={outlineActions}
        chapterHref={links.chapter}
        lessons={chapter.lessonsTotal}
        skillId={chapter.skillId}
        title={title(chapter)}
        trigger={<button className={LIST_ROW_INTERACTIVE_CLASS} type="button" />}
      >
        <ChapterContent chapter={chapter} />
        <RowChevron />
      </FarTopicSheet>
    );
  }

  if (chapter.skills.length > 0) {
    return (
      <Collapsible>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <ChapterContent chapter={chapter} />
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <FoldedNames names={chapter.skills} />
        </CollapsibleContent>
      </Collapsible>
    );
  }

  return (
    <ListRow>
      <ChapterContent chapter={chapter} />
    </ListRow>
  );
}

/** What a company's product taught in its latest versions, outside this plan. */
function ProductChapters({ links }: { links: StagesLinks }) {
  const { productCourses = [] } = usePlanScreen().plan;

  return productCourses.map(({ chapters, courseId, release }) => (
    <section className="flex flex-col gap-1" key={courseId}>
      <p className="text-muted-foreground text-xs">
        <CourseReleaseLabel release={release} />
      </p>
      <ListGroup>
        {chapters.map(({ chapterId, title }) => (
          <ListRowIconLink
            href={links.chapter(chapterId)}
            icon={<BookOpenIcon />}
            key={chapterId}
            title={title}
          />
        ))}
      </ListGroup>
    </section>
  ));
}

/** The plan's chapters, each to its own page: its map, its words, how deep it goes. */
export function ChaptersSheet({
  chapters,
  links,
  onOpenChange,
  open,
}: {
  chapters: readonly PlanChapter[];
  links: StagesLinks;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const title = useChaptersTitle();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">
          <ProductChapters links={links} />
          <ListGroup as="ol">
            {chapters.map((chapter) => (
              <li key={chapter.key}>
                <ChapterRow chapter={chapter} links={links} />
              </li>
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
