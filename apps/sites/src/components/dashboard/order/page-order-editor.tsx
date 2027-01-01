"use client";

import { isCourse } from "@zoonk/core/brands/lessons/course-lessons";
import {
  type PageOrder,
  type PlacedCourse,
  type ProductLessons,
} from "@zoonk/core/brands/lessons/page-order";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SortableList } from "@zoonk/learn/_components/sortable-list";
import { COURSES_WITH_TOPICS } from "@zoonk/learner-web/company/find-courses";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSheets } from "../courses/use-sheets";
import { HiddenLessons } from "./hidden-lessons";
import { LessonOrderRow } from "./lesson-order-row";
import { listMoves } from "./list-moves";
import { TopicDrawer } from "./topic-drawer";
import { TopicRows } from "./topic-rows";
import { usePageOrder } from "./use-page-order";

type Edits = Pick<ReturnType<typeof usePageOrder>, "hide" | "moveLessons" | "setTopic">;
type NamedTopic = { id: string; name: string };

function LessonRows({
  edits: { hide, moveLessons, setTopic },
  label,
  lessons,
  topics,
}: {
  edits: Edits;
  label: string;
  lessons: readonly PlacedCourse[];
  topics: readonly NamedTopic[];
}) {
  const ids = lessons.map(({ id }) => id);
  const onMove = (moved: readonly string[]) => moveLessons(lessons, moved);

  return (
    <SortableList
      items={lessons.map(({ id, title }) => ({ id, label: title }))}
      label={label}
      onReorder={onMove}
      renderItem={(_, index) => {
        const course = lessons[index];

        return (
          course && (
            <LessonOrderRow
              course={course}
              moves={{
                ...listMoves({ ids, index, onMove }),
                onHide: () => hide(course.placeId),
                onTopic: (topicId) => setTopic(course, topicId),
              }}
              topics={topics}
            />
          )
        );
      }}
      variant="rows"
    />
  );
}

function ProductOrder({
  isAlone,
  part: { lessons, product },
  ...rows
}: {
  edits: Edits;
  isAlone: boolean;
  part: ProductLessons;
  topics: readonly NamedTopic[];
}) {
  // The page shows a product's courses over its lessons, so neither moves among the others.
  const lists = [
    lessons.filter((lesson) => isCourse(lesson)),
    lessons.filter((lesson) => !isCourse(lesson)),
  ].filter((list) => list.length > 0);

  return (
    <PageSection aria-label={isAlone ? undefined : product.name}>
      {!isAlone && <PageSectionTitle>{product.name}</PageSectionTitle>}
      <div className="flex flex-col gap-6">
        {lists.map((list) => (
          <LessonRows {...rows} key={list[0]?.id} label={product.name} lessons={list} />
        ))}
      </div>
    </PageSection>
  );
}

export function PageOrderEditor({
  language,
  pageId,
  saved,
}: {
  language: string;
  pageId: string | null;
  saved: PageOrder;
}) {
  const t = useExtracted();

  const { moveTopics, order, removeTopic, show, ...edits } = usePageOrder({
    language,
    pageId,
    saved,
  });

  const naming = useSheets<{ topicId: string | null }>();
  const { hidden, products, topics } = order;
  const lessons = products.flatMap((part) => part.lessons);
  const topicsTitle = t("Topics");

  return (
    <>
      {products.map((part) => (
        <ProductOrder
          edits={edits}
          isAlone={products.length === 1}
          key={part.product.id}
          part={part}
          topics={topics.map(({ elsewhere, id, name }) => ({ id, name: name ?? elsewhere ?? "" }))}
        />
      ))}
      {(topics.length > 0 || lessons.length >= COURSES_WITH_TOPICS) && (
        <PageSection>
          <PageSectionTitle>{topicsTitle}</PageSectionTitle>
          {topics.length > 0 && (
            <TopicRows
              countOn={(id) => lessons.filter(({ topicId }) => topicId === id).length}
              label={topicsTitle}
              language={language}
              onMove={moveTopics}
              onRemove={removeTopic}
              onRename={(topicId) => naming.open({ topicId })}
              topics={topics}
            />
          )}
          <Button
            aria-haspopup="dialog"
            className="self-start"
            edge="start"
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() => naming.open({ topicId: null })}
            variant="ghost"
          >
            {t("Add a topic")}
          </Button>
        </PageSection>
      )}
      {hidden.length > 0 && <HiddenLessons lessons={hidden} onShow={show} />}
      {naming.sheets.map(({ key, state: sheet, subject }) => {
        const topic = topics.find(({ id }) => id === subject.topicId);

        return (
          (topic || subject.topicId === null) && (
            <TopicDrawer
              key={key}
              language={language}
              sheet={sheet}
              topic={topic}
              topics={topics}
            />
          )
        );
      })}
    </>
  );
}
