"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { ListChecksIcon, NetworkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { SubjectTopics } from "./subject-topics";
import { TopicFrequencySource } from "./syllabus-notes";
import { type SyllabusSubject } from "./syllabus-types";

function TopicsRow({
  chapterHref,
  fromMaterial,
  subject,
}: {
  chapterHref: (chapterId: string) => string;
  fromMaterial: boolean;
  subject: SyllabusSubject;
}) {
  const t = useExtracted();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const title = fromMaterial ? t("What your material covers") : t("What the exam asks");
  const total = subject.topics.length;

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
          <ListRowTrailing>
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
            <SubjectTopics chapterHref={chapterHref} labelledBy={titleId} topics={subject.topics} />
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
}: {
  chapterHref: (chapterId: string) => string;
  fromMaterial: boolean;
  children: React.ReactNode;
  mindMapsHref: string | null;
  subject: SyllabusSubject;
}) {
  const t = useExtracted();

  return (
    <ListGroup className="empty:hidden" data-slot="subject-more">
      {mindMapsHref && (
        <ListRowLink href={mindMapsHref}>
          <ListRowLeading>
            <ListRowIcon>
              <NetworkIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{t("Mind maps")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
      {subject.topics.length > 0 && (
        <TopicsRow chapterHref={chapterHref} fromMaterial={fromMaterial} subject={subject} />
      )}
      {children}
    </ListGroup>
  );
}
