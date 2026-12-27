"use client";

import { getGivePath, getShowLessonPath } from "@/lib/school-paths";
import { type FileTopic, type ReadTeacherFile } from "@zoonk/core/schools/library/teacher-file";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon, FileTextIcon, LockIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ItemCode } from "./item-code";

export type Found = Extract<ReadTeacherFile, { status: "ready" }>["data"] & { fileName: string };

/** A lesson we have that teaches what's in the file: it opens to look at, or goes to the class. */
function ReadyRow({
  found: { classId },
  lesson: { id, title },
  subjectId,
}: {
  found: Found;
  lesson: FileTopic["lessons"][number];
  subjectId: string;
}) {
  const t = useExtracted();

  return (
    <ListRowLinkWithAction
      action={
        <LearnLink
          className={buttonVariants({ size: "sm", variant: "outline" })}
          href={getGivePath({ classId, lessonId: id, subjectId })}
        >
          {t({ description: "[button] Gives the work to the students.", message: "Give it" })}
        </LearnLink>
      }
      href={getShowLessonPath({ classId, lessonId: id, subjectId })}
    >
      <ListRowIcon>
        <BookOpenIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
      </ListRowContent>
    </ListRowLinkWithAction>
  );
}

function TopicRow({
  isOn,
  onChange,
  topic: { canDo, is, item, title },
}: {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  topic: FileTopic;
}) {
  const t = useExtracted();

  return (
    <li>
      <label className={cn(LIST_ROW_INTERACTIVE_CLASS, "cursor-pointer")}>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
            <ListRowDescription>{canDo}</ListRowDescription>
          </ListRowContent>
          {is === "own" && (
            <ListRowTrailing>
              <LockIcon
                aria-label={t({
                  description: "A lesson nobody outside the teacher's school can see.",
                  message: "Only at your school",
                })}
                className="size-4"
                role="img"
              />
            </ListRowTrailing>
          )}
          {is !== "own" && item?.code && (
            <ListRowTrailing>
              <ItemCode>{item.code}</ItemCode>
            </ListRowTrailing>
          )}
        </ListRowBody>
        <Checkbox checked={isOn} className="self-center" onCheckedChange={onChange} />
      </label>
    </li>
  );
}

/** What's there already for what the file teaches, then what can be written, for its teacher to pick from. */
export function FoundTopics({
  found,
  mayUse,
  onDrop,
  onMayUse,
  onPick,
  picked,
  subjectId,
}: {
  found: Found;
  mayUse: boolean;
  onDrop: () => void;
  onMayUse: (mayUse: boolean) => void;
  onPick: (picked: number[]) => void;
  picked: readonly number[];
  subjectId: string;
}) {
  const t = useExtracted();
  const { fileName, topics } = found;

  const ready = [
    ...new Map(topics.flatMap(({ lessons }) => lessons).map((one) => [one.id, one])).values(),
  ];

  const toWrite = topics.flatMap((topic, index) =>
    topic.is === "ready" ? [] : [{ index, topic }],
  );

  return (
    <div className="flex max-w-162 flex-col gap-9">
      <div className="bg-muted/60 flex items-center gap-2.5 self-start rounded-xl py-1.5 ps-4 pe-1.5 text-sm">
        <FileTextIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 truncate">{fileName}</span>
        <Button
          aria-label={t("Take this file out")}
          onClick={onDrop}
          size="icon-sm"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      {topics.length === 0 && (
        <p role="status">{t("We didn’t find anything to teach in this file.")}</p>
      )}
      {ready.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Ready to use")}</PageSectionTitle>
          <ListGroup>
            {ready.map((lesson) => (
              <ReadyRow found={found} key={lesson.id} lesson={lesson} subjectId={subjectId} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {toWrite.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "[heading] Lessons that aren't there yet and can be written.",
              message: "To be written",
            })}
          </PageSectionTitle>
          <ListGroup as="ul">
            {toWrite.map(({ index, topic }) => (
              <TopicRow
                isOn={picked.includes(index)}
                key={topic.title}
                onChange={(isOn) =>
                  onPick(isOn ? [...picked, index] : picked.filter((one) => one !== index))
                }
                topic={topic}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {hasOwn({ picked, topics }) && (
        <label className="flex min-h-11 items-start gap-2.5 text-sm leading-6">
          <Checkbox checked={mayUse} className="mt-1" onCheckedChange={onMayUse} />
          {t("I wrote this or I’m allowed to use it.")}
        </label>
      )}
    </div>
  );
}

/** Whether anything of the file itself would be used. */
export function hasOwn({
  picked,
  topics,
}: {
  picked: readonly number[];
  topics: readonly FileTopic[];
}): boolean {
  return picked.some((index) => topics[index]?.is === "own");
}
