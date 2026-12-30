"use client";

import {
  type PageOrder,
  type PlacedCourse,
  type ProductLessons,
} from "@zoonk/core/brands/lessons/page-order";
import { PageSection, PageSectionLabel, PageSectionTitle } from "@zoonk/learn/_components/page";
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

/** One product's lessons as its page has them: why it's worth it, then how to use it. */
function ProductOrder({
  isAlone,
  lessons: { howTo, product, why },
  ...rows
}: {
  edits: Edits;
  /** The page has no other product's, so nothing says which one this is. */
  isAlone: boolean;
  lessons: ProductLessons;
  topics: readonly NamedTopic[];
}) {
  const t = useExtracted();
  const Title = isAlone ? PageSectionTitle : PageSectionLabel;

  const howToTitle = t({
    description:
      "Over the lessons on a company's page that each teach one task with its product. It stands alone as a heading, over whole titles such as “Send an invoice”, so in Portuguese it’s “Como fazer”, never “Como”.",
    message: "How to",
  });

  return (
    <PageSection aria-label={isAlone ? undefined : product.name}>
      {!isAlone && <PageSectionTitle>{product.name}</PageSectionTitle>}
      {why.length > 0 && <LessonRows {...rows} label={t("Why it’s worth it")} lessons={why} />}
      {howTo.length > 0 && (
        <>
          <Title className={isAlone && why.length > 0 ? "pt-6" : undefined}>{howToTitle}</Title>
          <LessonRows {...rows} label={howToTitle} lessons={howTo} />
        </>
      )}
    </PageSection>
  );
}

/** The page's lessons where visitors find them, then its topics and what's hidden. */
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

  /** The topic being named, or a new one. */
  const naming = useSheets<{ topicId: string | null }>();
  const { hidden, products, topics } = order;
  const lessons = products.flatMap(({ howTo, why }) => [...why, ...howTo]);
  const topicsTitle = t("Topics");

  return (
    <>
      {products.map((part) => (
        <ProductOrder
          edits={edits}
          isAlone={products.length === 1}
          key={part.product.id}
          lessons={part}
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
