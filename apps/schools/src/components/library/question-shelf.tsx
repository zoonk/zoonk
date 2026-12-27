import { getPiecePath, getQuestionShelfPath } from "@/lib/school-paths";
import { type QuestionShelf } from "@zoonk/core/schools/library/get-question-shelf";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";
import { TopicRow } from "./found-items";
import { ListCredits } from "./official-text";

/** The questions there are for a grade in a subject, by official code. */
export function QuestionShelfView({
  gradeNames,
  shelf: { gradeKey, gradeKeys, items, subjectKey, subjects },
}: {
  gradeNames: Record<string, string>;
  shelf: Omit<QuestionShelf, "subjects"> & { subjects: { key: string; name: string }[] };
}) {
  const t = useExtracted();

  if (!gradeKey) {
    return <p className="text-muted-foreground text-sm">{t("No questions here yet")}</p>;
  }

  return (
    <PageTabsGroup>
      {gradeKeys.length > 1 && (
        <PageTabs label={t("Grades")}>
          {gradeKeys.map((key) => (
            <PageTab
              current={key === gradeKey}
              href={getQuestionShelfPath({ gradeKey: key, subjectKey: subjectKey ?? undefined })}
              key={key}
            >
              {gradeNames[key] ?? key}
            </PageTab>
          ))}
        </PageTabs>
      )}
      {subjects.length > 1 && (
        <PageTabs label={t("Subjects")}>
          {subjects.map(({ key, name }) => (
            <PageTab
              current={key === subjectKey}
              href={getQuestionShelfPath({ gradeKey, subjectKey: key })}
              key={key}
            >
              {name}
            </PageTab>
          ))}
        </PageTabs>
      )}
      <div className="flex flex-col gap-6">
        <ListGroup as="ul">
          {items.map((item) => (
            <TopicRow
              href={getPiecePath({ gradeKey, itemId: item.id, piece: "questions" })}
              item={item}
              key={item.id}
            >
              {t({
                description: "[assessment-count] How many questions a test has.",
                id: "testQuestions",
                message: "{count, plural, one {# question} other {# questions}}",
                values: { count: item.questions },
              })}
            </TopicRow>
          ))}
        </ListGroup>
        <ListCredits items={items} />
      </div>
    </PageTabsGroup>
  );
}
