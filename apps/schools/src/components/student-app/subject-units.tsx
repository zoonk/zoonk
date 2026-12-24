"use client";

import {
  type MySubjectPage,
  type SubjectLesson,
} from "@zoonk/core/schools/student/get-my-subjects";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";
import { ItemRow } from "./item-row";

function LessonRow({ lesson: { item, state, title } }: { lesson: SubjectLesson }) {
  const t = useExtracted();

  if (!item) {
    return (
      <ListRow>
        <ListRowLeading>
          <StatusMark label={t("Your class isn’t there yet")} status="todo" />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="text-muted-foreground font-normal">{title}</ListRowTitle>
        </ListRowContent>
      </ListRow>
    );
  }

  const marks = {
    ahead: <StatusMark status="todo" />,
    done: <StatusMark label={t("Done")} status="done" />,
    next: <StatusMark label={t("Next")} status="next" />,
    open: <StatusMark status="todo" />,
  };

  return <ItemRow item={{ ...item, title }} lead={marks[state]} />;
}

/** The course in its own order, then whatever else the teacher gave in this subject. */
export function SubjectUnits({ others, units }: Pick<MySubjectPage, "others" | "units">) {
  const t = useExtracted();

  return (
    <>
      {units.map(({ id, lessons, title }) => (
        <PageSection key={id}>
          <PageSectionTitle>{title}</PageSectionTitle>
          <ListGroup>
            {lessons.map((lesson) => (
              <LessonRow key={lesson.key} lesson={lesson} />
            ))}
          </ListGroup>
        </PageSection>
      ))}
      {others.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("From your teacher")}</PageSectionTitle>
          <ListGroup>
            {others.map(({ isDone, ...item }) => (
              <ItemRow
                item={item}
                key={item.key}
                lead={
                  <StatusMark
                    label={isDone ? t("Done") : undefined}
                    status={isDone ? "done" : "todo"}
                  />
                }
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
