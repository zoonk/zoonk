"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "../_components/list-group";
import { PageSectionLabel } from "../_components/page";
import { FrequencyChip, setsApart } from "./frequency-chip";
import { TopicChapters } from "./subject-topic-chapters";
import { type SyllabusChapter, type SyllabusTopic } from "./syllabus-types";
import { TopicMark, type TopicMarkState } from "./topic-mark";
import { TopicNote } from "./topic-note";
import { type TopicGroup, groupTopics } from "./topic-number";
import { TopicNumber } from "./topic-number-label";

const CHILD_INDENT = ["", "pl-0", "pl-5", "pl-10"] as const;

type Group = TopicGroup<SyllabusTopic>;

function groupItems(group: Group): SyllabusTopic[] {
  return [group.topic, ...group.children.map((child) => child.topic)];
}

function getGroupChapters(group: Group): SyllabusChapter[] {
  const chapters = groupItems(group).flatMap((topic) => topic.chapters);
  const keys = chapters.map((chapter) => chapter.chapterId ?? chapter.title);

  return chapters.filter((_, index) => keys.indexOf(keys[index] ?? "") === index);
}

function getChaptersShare(chapters: readonly SyllabusChapter[]): number {
  const total = chapters.reduce((sum, chapter) => sum + chapter.lessonsTotal, 0);
  const done = chapters.reduce((sum, chapter) => sum + chapter.lessonsDone, 0);

  return total > 0 ? done / total : 0;
}

function getTopicMark(topic: SyllabusTopic): TopicMarkState | null {
  if (topic.status === null) {
    return null;
  }

  if (topic.status === "inProgress") {
    return { kind: "inProgress", share: getChaptersShare(topic.chapters) };
  }

  return { kind: topic.status };
}

function getGroupMark(topics: readonly SyllabusTopic[]): TopicMarkState | null {
  if (topics.some((topic) => topic.status === null)) {
    return null;
  }

  const planned = topics.filter((topic) => topic.status !== "notPlanned");
  const known = planned.filter((topic) => topic.status === "known").length;

  const studied = planned.filter(
    (topic) => topic.status === "studied" || topic.status === "known",
  ).length;

  const begun = planned.filter((topic) => topic.status === "inProgress").length;

  if (planned.length === 0) {
    return { kind: "notPlanned" };
  }

  if (known === planned.length) {
    return { kind: "known" };
  }

  if (studied === planned.length) {
    return { kind: "studied" };
  }

  if (studied + begun === 0) {
    return { kind: "toStudy" };
  }

  return { kind: "inProgress", share: (studied + begun / 2) / planned.length };
}

function useStatusText() {
  const t = useExtracted();

  return (mark: TopicMarkState | null): string => {
    if (!mark) {
      return "";
    }

    switch (mark.kind) {
      case "studied":
        return t(", studied");
      case "known":
        return t(", you know this");
      case "inProgress":
        return t(", in progress");
      case "notPlanned":
        return t(", not in your plan");
      case "toStudy":
        return t(", to study");
      default:
        return mark satisfies never;
    }
  };
}

function ChildTopic({ child, isMarked }: { child: Group["children"][number]; isMarked: boolean }) {
  const statusText = useStatusText();
  const mark = getTopicMark(child.topic);

  return (
    <li className={cn("flex gap-3 py-2", CHILD_INDENT[Math.min(child.depth, 3)])}>
      <span className="flex h-5 items-center">
        <TopicMark holdsRoom={isMarked} mark={mark} small />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-sm", mark?.kind === "notPlanned" && "text-muted-foreground")}>
          <TopicNumber number={child.number} />
          {child.text}
          <span className="sr-only">{statusText(mark)}</span>
        </span>
        <TopicNote topic={child.topic} />
      </div>
    </li>
  );
}

function GroupCount({ group }: { group: Group }) {
  const t = useExtracted();
  const topics = groupItems(group);

  if (group.children.length === 0 || topics.some((topic) => topic.status === null)) {
    return null;
  }

  const studied = topics.filter(
    (topic) => topic.status === "studied" || topic.status === "known",
  ).length;

  return (
    <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
      <span aria-hidden="true">{`${studied}/${topics.length}`}</span>
      <span className="sr-only">
        {t(
          "{total, plural, one {{done, number} of # topic studied} other {{done, number} of # topics studied}}",
          { done: studied, total: topics.length },
        )}
      </span>
    </span>
  );
}

function getGroupFrequency(group: Group): SyllabusTopic["frequency"] {
  return groupItems(group).some((topic) => topic.frequency === "high") ? "high" : null;
}

/** `isMarked` when any topic of the subject has a mark, so each keeps its room. */
type GroupProps = { group: Group; isMarked: boolean; showFrequency: boolean };

function GroupLine({ group, isMarked, showFrequency }: GroupProps) {
  const statusText = useStatusText();
  const mark = getGroupMark(groupItems(group));

  return (
    <>
      <ListRowLeading>
        <TopicMark holdsRoom={isMarked} mark={mark} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(mark?.kind === "notPlanned" && "text-muted-foreground")}>
            <TopicNumber number={group.number} />
            {group.text}
            <span className="sr-only">{statusText(mark)}</span>
          </ListRowTitle>
          {group.children.length === 0 && <TopicNote topic={group.topic} />}
        </ListRowContent>
        <ListRowTrailing className="empty:hidden">
          {showFrequency && <FrequencyChip frequency={getGroupFrequency(group)} />}
          <GroupCount group={group} />
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

function TopicGroupRow({
  chapterHref,
  ...props
}: GroupProps & { chapterHref: ((chapterId: string) => string) | null }) {
  const { group, isMarked } = props;
  const chapters = getGroupChapters(group);

  if (group.children.length === 0 && chapters.length === 0) {
    return (
      <ListRow>
        <GroupLine {...props} />
      </ListRow>
    );
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
        <GroupLine {...props} />
        <FoldChevron />
      </CollapsibleTrigger>

      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <div className="nested-rows flex flex-col pb-2 @max-2xs/topics:[--row-indent:0rem]">
          {group.children.length > 0 && (
            <ul className="flex flex-col">
              {group.children.map((child) => (
                <ChildTopic child={child} isMarked={isMarked} key={child.topic.name} />
              ))}
            </ul>
          )}
          {chapters.length > 0 && (
            <div className={cn(group.children.length > 0 && "border-border/70 mt-1 border-t pt-1")}>
              <TopicChapters chapterHref={chapterHref} chapters={chapters} />
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

type HeadingRun = { heading: string | null; topics: SyllabusTopic[] };

function splitByHeading(topics: readonly SyllabusTopic[]): HeadingRun[] {
  const starts = topics.flatMap((topic, index) =>
    index === 0 || topic.heading !== topics[index - 1]?.heading ? [index] : [],
  );

  return starts.map((start, position) => ({
    heading: topics[start]?.heading ?? null,
    topics: topics.slice(start, starts[position + 1] ?? topics.length),
  }));
}

const getHeadingId = (index: number) => `subject-topics-heading-${index}`;

export function SubjectTopics({
  chapterHref,
  labelledBy,
  topics,
}: {
  chapterHref: ((chapterId: string) => string) | null;
  labelledBy: string;
  topics: readonly SyllabusTopic[];
}) {
  const showFrequency = setsApart(topics);
  const isMarked = topics.some((topic) => topic.status !== null);

  return splitByHeading(topics).map((run, index) => (
    <div className="@container/topics flex flex-col gap-2" key={run.heading ?? `topics-${index}`}>
      {run.heading && <PageSectionLabel id={getHeadingId(index)}>{run.heading}</PageSectionLabel>}

      <ListGroup as="ul" aria-labelledby={run.heading ? getHeadingId(index) : labelledBy}>
        {groupTopics(run.topics).map((group) => (
          <li key={group.topic.name}>
            <TopicGroupRow
              chapterHref={chapterHref}
              group={group}
              isMarked={isMarked}
              showFrequency={showFrequency}
            />
          </li>
        ))}
      </ListGroup>
    </div>
  ));
}
