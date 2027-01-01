"use client";

import { Pager } from "@/components/look/pager";
import { saveCommentAction } from "@/lib/marks-actions";
import { getReportsPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type ClassReports } from "@zoonk/core/schools/marks/get-marks";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PickList } from "./pick-list";
import { ReportFacts } from "./report-facts";
import { useDrafts } from "./use-drafts";

const MAX_COMMENT = 1500;

/** What's next for this student: a first draft for everyone, another one, or that it's right. */
function ReportBar({
  canDraft,
  exit,
  isAsking,
  isDraft,
  isKept,
  isSaving,
  isWriting,
  onDraftAll,
  onKeep,
  onRewrite,
  text,
}: {
  canDraft: boolean;
  /** Where Done goes, once every student has their words. */
  exit: ReturnType<typeof getReportsPath> | null;
  isAsking: boolean;
  isDraft: boolean;
  isKept: boolean;
  isSaving: boolean;
  isWriting: boolean;
  onDraftAll: () => void;
  onKeep: () => void;
  onRewrite: () => void;
  text: string;
}) {
  const t = useExtracted();

  // Their own words need no approval, only a draft does.
  const ownLabel = isDraft
    ? t({ description: "A teacher keeps what AI drafted about a student.", message: "Looks right" })
    : t("Save");

  const keepLabel = isKept
    ? t({
        description: "[navigation-action] Goes to the next student.",
        id: "nextStudent",
        message: "Next",
      })
    : ownLabel;

  if (canDraft && text === "" && !isWriting) {
    return (
      <BottomBar>
        <EnterButton busy={isAsking} onClick={onDraftAll}>
          {t({
            description: "AI writes a first draft of every student's comment.",
            message: "Draft them all",
          })}
        </EnterButton>
      </BottomBar>
    );
  }

  return (
    <BottomBar>
      <BottomBarActions stackSecondary>
        {canDraft && !isWriting && (
          <Button busy={isAsking} onClick={onRewrite} size="xl" variant="outline">
            {t({
              description: "AI writes another draft of one comment.",
              message: "Write it again",
            })}
          </Button>
        )}
        {exit ? (
          <EnterLink href={exit}>
            {t({ description: "[button] Leaves a screen where nothing is left.", message: "Done" })}
          </EnterLink>
        ) : (
          <EnterButton busy={isSaving} disabled={isWriting || text === ""} onClick={onKeep}>
            {keepLabel}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

/**
 * What a teacher says of each student in a term's report, one at a time, beside what the record says. A draft
 * is only a draft: it's on no report until somebody read it, and there's no way to keep them all at once.
 */
export function ReportsScreen({
  reports,
  first,
  title,
}: {
  first: string;
  reports: ClassReports;
  title: React.ReactNode;
}) {
  const t = useExtracted();
  const { canDraft, classId, classSubjectId, mayWrite, students, termKey } = reports;
  const { ask, drafts, isAsking, keep } = useDrafts(reports);

  const { change, pending } = useChange({
    alreadySeen: t("Students already have it. Ask whoever leads the school to change it."),
    termClosed: t("Comments stay as they are once grades are closed."),
    yearClosed: t("This school year is closed."),
  });

  const stateOf = (id: string) => drafts.find(({ enrollmentId }) => enrollmentId === id);
  const isDone = (id: string) => stateOf(id)?.state === "done";

  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      students.findIndex(({ state, enrollmentId }) =>
        first === "all" ? state !== "done" : enrollmentId === first,
      ),
    ),
  );

  /** What's typed and not kept yet, for whoever the teacher left half written. */
  const [typedOf, setTypedOf] = useState<ReadonlyMap<string, string>>(new Map());
  const student = students[index];
  const typed = (student && typedOf.get(student.enrollmentId)) ?? null;
  const draft = student && stateOf(student.enrollmentId);
  const text = typed ?? draft?.text ?? "";
  const isWriting = draft?.state === "writing";
  const onlyFacts = !mayWrite && !isWriting && text.trim() === "";
  const isEveryoneDone = students.every(({ enrollmentId }) => isDone(enrollmentId));

  const back = {
    href: getReportsPath({ classId, subjectId: classSubjectId, termKey }),
    label: t("Report cards"),
  };

  const type = (id: string, words: string | null) =>
    setTypedOf((now) => {
      const others = [...now].filter(([key]) => key !== id);
      return new Map(words === null ? others : [...others, [id, words]]);
    });

  const goOn = () => {
    const after = [...students.keys()].map((step) => (index + 1 + step) % students.length);
    const next = after.find((at) => at !== index && !isDone(students[at]?.enrollmentId ?? ""));
    setIndex(next ?? index);
  };

  if (!student) {
    return (
      <PlaceChildPage back={back} title={title}>
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      </PlaceChildPage>
    );
  }

  const { enrollmentId } = student;
  const isKept = draft?.state === "done" && typed === null;

  const looksRight = () => {
    const said = text.trim();

    change((why) => saveCommentAction({ classSubjectId, enrollmentId, termKey, text: said, why }), {
      onDone: () => {
        keep(enrollmentId, said);
        type(enrollmentId, null);
        goOn();
      },
    });
  };

  return (
    <PlaceChildPage
      back={back}
      bar={
        mayWrite && (
          <ReportBar
            canDraft={canDraft}
            exit={isEveryoneDone && isKept ? back.href : null}
            isAsking={isAsking}
            isDraft={draft?.state === "draft"}
            isKept={isKept}
            isSaving={pending}
            isWriting={isWriting}
            onDraftAll={() => ask(null)}
            onKeep={isKept ? goOn : looksRight}
            onRewrite={() => {
              type(enrollmentId, null);
              ask(enrollmentId);
            }}
            text={text.trim()}
          />
        )
      }
      title={title}
    >
      <PickList
        current={enrollmentId}
        label={t("Students")}
        onPick={(id) => setIndex(students.findIndex((one) => one.enrollmentId === id))}
        people={students.map((one) => ({
          id: one.enrollmentId,
          isDone: isDone(one.enrollmentId),
          name: one.name.full,
        }))}
      >
        <div className="flex items-center gap-3.5">
          <PersonFace
            isNamed
            size={44}
            person={{ id: student.enrollmentId, name: student.name.full }}
          />
          <h2 className="min-w-0 truncate text-xl font-semibold tracking-[-0.02em]">
            {student.name.full}
          </h2>
          <Pager
            className="ms-auto"
            current={index + 1}
            of={students.length}
            open={{ onClick: () => setIndex((index + 1) % students.length) }}
          />
        </div>
        {isWriting && (
          <div
            aria-label={t("Writing…")}
            className="border-input flex min-h-40 flex-col gap-3 rounded-2xl border p-5"
            role="status"
          >
            <Skeleton className="h-5 w-full rounded-sm" />
            <Skeleton className="h-5 w-11/12 rounded-sm" />
            <Skeleton className="h-5 w-3/5 rounded-sm" />
          </div>
        )}
        {!isWriting && !onlyFacts && (
          <Textarea
            aria-label={t("What to say about {name}", { name: student.name.short })}
            className="field-sizing-content min-h-40 rounded-2xl p-5 text-lg leading-8 md:text-lg"
            key={enrollmentId}
            maxLength={MAX_COMMENT}
            onChange={(event) => type(enrollmentId, event.target.value)}
            placeholder={mayWrite ? t("Comment") : undefined}
            readOnly={!mayWrite}
            value={text}
          />
        )}
        <ReportFacts onlyFacts={onlyFacts} reports={reports} student={student} />
      </PickList>
    </PlaceChildPage>
  );
}
