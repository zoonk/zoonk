"use client";

import { type BrandAcademy, type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SortableGroups } from "@zoonk/learn/_components/sortable-groups";
import { SortableList } from "@zoonk/learn/_components/sortable-list";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { HiddenCourses } from "./hidden-courses";
import { NO_TOPIC, type PageCoursesState, listTopicCourses } from "./move-course";
import { PageCourseRow } from "./page-course-row";
import { TopicDrawer } from "./topic-drawer";
import { TopicHeading } from "./topic-heading";
import { usePageCourses } from "./use-page-courses";
import { useSheets } from "./use-sheets";

type Look = Pick<BrandAcademy, "color" | "language" | "waiting">;

type HowToEdits = {
  onHide: (id: string) => void;
  onReorder: (courses: readonly TeamCourse[], ids: readonly string[]) => void;
};

/** How to use one product, in the order people take its courses. */
function HowToRows({
  courses,
  name,
  onHide,
  onReorder,
  waiting,
  ...look
}: HowToEdits & Look & { courses: readonly TeamCourse[]; name: string }) {
  const ids = courses.map(({ id }) => id);

  return (
    <SortableList
      items={courses.map(({ id, title }) => ({ id, label: title }))}
      label={name}
      onReorder={(order) => onReorder(courses, order)}
      renderItem={({ id }, index) => {
        const course = courses.find((row) => row.id === id);

        const moveTo = (place: number) =>
          onReorder(courses, ids.toSpliced(index, 1).toSpliced(place, 0, id));

        return (
          course && (
            <PageCourseRow
              {...look}
              course={course}
              isWaiting={waiting.includes(id)}
              moves={{
                onDown: index < courses.length - 1 ? () => moveTo(index + 1) : undefined,
                onHide: () => onHide(course.placeId),
                onUp: index > 0 ? () => moveTo(index - 1) : undefined,
              }}
              number={index + 1}
            />
          )
        );
      }}
      variant="rows"
    />
  );
}

/** The page's first topic, which teaches how to use each product. It isn't one a team names. */
function StartHere({ howTo, ...rows }: HowToEdits & Look & Pick<PageCoursesState, "howTo">) {
  const t = useExtracted();
  const taught = howTo.filter(({ courses }) => courses.length > 0);

  return taught.map(({ courses, product }) => {
    const name =
      taught.length > 1
        ? t({
            description:
              "Over the courses that teach how to use one of a company's products. {product} is its name.",
            message: "Start here: {product}",
            values: { product: product.name },
          })
        : t({
            description:
              "The first topic of a company's courses, which teach how to use its products, in order.",
            message: "Start here",
          });

    return (
      <PageSection key={product.id}>
        <PageSectionTitle>{name}</PageSectionTitle>
        <HowToRows {...rows} courses={courses} name={name} />
      </PageSection>
    );
  });
}

/**
 * The page's own courses, as customers find them: how to use each product first, then each topic's,
 * and what's hidden at the end.
 */
export function PageCourses({
  children,
  saved,
  waiting,
  ...look
}: Look & {
  /** The company's other courses, over the ones it hid. */
  children?: React.ReactNode;
  saved: PageCoursesState;
}) {
  const t = useExtracted();
  const { language } = look;

  const { hide, move, moveTopic, removeTopic, reorderHowTo, show, state } = usePageCourses({
    language,
    saved,
  });

  /** The topic being named, or a new one. */
  const naming = useSheets<{ topicId: string | null }>();
  const { hidden, howTo, topics } = state;

  const otherName =
    topics.length > 0
      ? t({
          description: "Over a company's courses that aren't on any of its page's topics.",
          message: "No topic",
        })
      : t("Courses");

  const names = [
    ...topics.map(({ elsewhere, id, name }) => ({ id, name: name ?? elsewhere ?? "" })),
    { id: NO_TOPIC, name: otherName },
  ];

  const lists = listTopicCourses(state);

  const place = new Map(
    lists.flatMap(({ courses }) => courses.map((course) => [course.id, course])),
  );

  const groups = lists
    .filter(({ courses, id }) => id !== NO_TOPIC || courses.length > 0)
    .map(({ courses, id }) => ({
      id,
      items: courses.map((course) => ({ id: course.id, label: course.title })),
      label: names.find((topic) => topic.id === id)?.name ?? "",
    }));

  return (
    <>
      <StartHere {...look} howTo={howTo} onHide={hide} onReorder={reorderHowTo} waiting={waiting} />
      <SortableGroups
        className="flex flex-col gap-10"
        groups={groups}
        onMove={move}
        renderGroup={({ id, label }, rows) => {
          const index = topics.findIndex((topic) => topic.id === id);
          const topic = topics[index];

          return (
            <PageSection>
              {topic ? (
                <TopicHeading
                  language={language}
                  onDown={index < topics.length - 1 ? () => moveTopic(id, 1) : undefined}
                  onRemove={() => removeTopic(id)}
                  onRename={() => naming.open({ topicId: id })}
                  onUp={index > 0 ? () => moveTopic(id, -1) : undefined}
                  topic={topic}
                />
              ) : (
                topics.length > 0 && <PageSectionTitle>{label}</PageSectionTitle>
              )}
              {rows}
            </PageSection>
          );
        }}
        renderItem={({ id }, { groupId, index }) => {
          const course = place.get(id);
          const count = groups.find((group) => group.id === groupId)?.items.length ?? 0;

          return (
            course && (
              <PageCourseRow
                {...look}
                course={course}
                isWaiting={waiting.includes(id)}
                moves={{
                  onDown:
                    index < count - 1 ? () => move({ groupId, id, index: index + 1 }) : undefined,
                  onHide: () => hide(course.placeId),
                  onUp: index > 0 ? () => move({ groupId, id, index: index - 1 }) : undefined,
                  topics:
                    topics.length > 0
                      ? {
                          all: names,
                          current: groupId,
                          onPick: (picked) =>
                            move({
                              groupId: picked,
                              id,
                              index: lists.find((list) => list.id === picked)?.courses.length ?? 0,
                            }),
                        }
                      : undefined,
                }}
              />
            )
          );
        }}
      />
      <Button
        className="self-start"
        edge="start"
        icon={<PlusIcon aria-hidden="true" />}
        aria-haspopup="dialog"
        onClick={() => naming.open({ topicId: null })}
        variant="ghost"
      >
        {t("Add a topic")}
      </Button>
      {children}
      {hidden.length > 0 && (
        <HiddenCourses color={look.color} courses={hidden} language={language} onShow={show} />
      )}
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
