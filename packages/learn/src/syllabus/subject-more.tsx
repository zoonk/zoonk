"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { ListChecksIcon, NetworkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowIconLink,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageSectionLabel } from "../_components/page";
import { SheetHeader } from "../_components/sheet-header";
import { useMinimumLine } from "../exam/use-subject-score";
import { writtenTaskFacts } from "../writing/written-task-facts";
import { SubjectTopics } from "./subject-topics";
import { type WrittenSubject } from "./subject-written-score";
import { TopicFrequencySource } from "./syllabus-notes";
import { type SyllabusSubject } from "./syllabus-types";

function WrittenQuestionRow({ question }: { question: string }) {
  return (
    <ListRow>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{question}</ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </ListRow>
  );
}

/** What a written test asks: its questions in the exam's own words, and the least to earn in them. */
type WrittenAsks = { minimum: string | null; questions: string[] };

function WrittenQuestions({ isAlone, minimum, questions }: WrittenAsks & { isAlone: boolean }) {
  const t = useExtracted();
  const labelId = useId();

  return (
    <div className="flex flex-col gap-2">
      {!isAlone && (
        <PageSectionLabel id={labelId}>
          {t({
            description: "Labels an exam subject's questions that are answered in writing.",
            message: "Written questions",
          })}
        </PageSectionLabel>
      )}
      {questions.length > 0 && (
        <ListGroup aria-labelledby={isAlone ? undefined : labelId} as="ul">
          {questions.map((question) => (
            <li key={question}>
              <WrittenQuestionRow question={question} />
            </li>
          ))}
        </ListGroup>
      )}
      {minimum && <p className="text-muted-foreground text-xs">{minimum}</p>}
    </div>
  );
}

function TopicsRow({
  asks,
  chapterHref,
  fromMaterial,
  subject,
}: {
  asks: WrittenAsks | null;
  chapterHref: (chapterId: string) => string;
  fromMaterial: boolean;
  subject: SyllabusSubject;
}) {
  const t = useExtracted();
  const titleId = useId();
  const topicsId = useId();
  const [open, setOpen] = useState(false);
  const title = fromMaterial ? t("What your material covers") : t("What the exam asks");
  const total = subject.topics.length;
  // Topics under the notice's own headings need no other name.
  const namesTopics = asks !== null && total > 0 && !subject.topics[0]?.heading;

  return (
    <>
      <ListRowButton aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ListRowLeading>
          <ListRowIcon>
            <ListChecksIcon />
          </ListRowIcon>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className={cn(total === 0 && "hidden")}>
            {subject.topicsStudied === null
              ? t("{count, plural, one {# topic} other {# topics}}", { count: total })
              : t(
                  "{total, plural, one {{done, number} of # topic} other {{done, number} of # topics}}",
                  { done: subject.topicsStudied, total },
                )}
          </ListRowTrailing>
        </ListRowBody>
      </ListRowButton>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle id={titleId}>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2">
            {asks && <WrittenQuestions {...asks} isAlone={total === 0} />}
            {namesTopics && (
              <PageSectionLabel id={topicsId}>
                {t({ description: "Labels the topics an exam subject tests.", message: "Topics" })}
              </PageSectionLabel>
            )}
            <SubjectTopics
              chapterHref={chapterHref}
              labelledBy={namesTopics ? topicsId : titleId}
              topics={subject.topics}
            />
            <TopicFrequencySource source={subject.topicFrequencySource} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

/** What else the subject holds, one row each: its mind maps, and what the exam asks of it. */
export function SubjectMore({
  children,
  chapterHref,
  fromMaterial,
  mindMapsHref,
  subject,
  written,
}: {
  chapterHref: (chapterId: string) => string;
  fromMaterial: boolean;
  children: React.ReactNode;
  mindMapsHref: string | null;
  subject: SyllabusSubject;
  written: WrittenSubject | null;
}) {
  const t = useExtracted();
  const minimumLine = useMinimumLine();
  const questions = writtenTaskFacts(written?.tasks);
  const minimum = written && minimumLine(written.points);
  const asks = questions.length > 0 || minimum ? { minimum, questions } : null;

  return (
    <ListGroup className="empty:hidden" data-slot="subject-more">
      {mindMapsHref && (
        <ListRowIconLink href={mindMapsHref} icon={<NetworkIcon />} title={t("Mind maps")} />
      )}
      {(asks || subject.topics.length > 0) && (
        <TopicsRow
          asks={asks}
          chapterHref={chapterHref}
          fromMaterial={fromMaterial}
          subject={subject}
        />
      )}
      {children}
    </ListGroup>
  );
}
