"use client";

import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { CodeListing } from "@zoonk/learn/code/code-listing";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { ACTIVITY_CARD_CLASS, ActivityCanvasLabel } from "../_components/activity-canvas";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { runQuery } from "../_sandbox/run-query";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityCheckedProps } from "../activity-renderer";
import { compareRows } from "./sql-rows";
import { SqlRowsTable } from "./sql-table";

type SqlContent = ActivityContentFor<"sqlPlayground">;

function useVerifiedSolution(content: SqlContent): string | null {
  const [verified, setVerified] = useState<string | null>(null);

  useEffect(() => {
    const subscription = { isActive: true };

    void runQuery({ query: content.fields.solution, tables: content.fields.tables }).then((run) => {
      const works =
        run.status === "done" &&
        checkActivityAnswer(content, {
          columns: run.result.columns,
          kind: "rows",
          rows: run.result.rows,
        });

      if (subscription.isActive && works) {
        setVerified(content.fields.solution);
      }
    });

    return () => {
      subscription.isActive = false;
    };
  }, [content]);

  return verified;
}

/** The rows the query had to return, the mistakes that miss them and a query that works. */
export function SqlPlaygroundExplain({
  answer,
  content,
  isCorrect,
}: ActivityCheckedProps<"sqlPlayground">) {
  const t = useExtracted();
  const solution = useVerifiedSolution(content);
  const expected = expectedInteraction(getActivityExpected(content), "rows");

  if (!expected) {
    return null;
  }

  const { expectedFound } = compareRows({
    actual: answer?.kind === "rows" ? answer.rows : [],
    expected: expected.rows,
    orderMatters: expected.orderMatters,
  });

  return (
    <div className="flex flex-col gap-4" data-slot="activity-explain">
      {!isCorrect && (
        <div className="flex flex-col gap-1.5">
          <ActivityCanvasLabel className="font-medium">
            {expected.orderMatters ? t("Expected result, in this order") : t("Expected result")}
          </ActivityCanvasLabel>
          <SqlRowsTable
            caption={t("Expected result")}
            columns={expected.columns}
            rowStates={expectedFound.map((found) => (found ? "plain" : "missing"))}
            rows={expected.rows}
          />
        </div>
      )}

      {!isCorrect && content.fields.mistakes.length > 0 && (
        <ExplainLines>
          {content.fields.mistakes.map((item) => (
            <ExplainLine key={item.mistake} note={<LessonRichText text={item.feedback} />}>
              <LessonRichText text={item.mistake} />
            </ExplainLine>
          ))}
        </ExplainLines>
      )}

      {solution && (
        <div className="flex flex-col gap-1.5">
          <ActivityCanvasLabel className="font-medium">
            {t("A query that works")}
          </ActivityCanvasLabel>
          <div className={ACTIVITY_CARD_CLASS}>
            <CodeListing code={solution} label={t("A query that works")} language="sql" />
          </div>
        </div>
      )}
    </div>
  );
}
