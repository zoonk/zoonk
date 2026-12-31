"use client";

import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailFacts, DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import {
  DetailAside,
  DetailContent,
  DetailContinueLink,
  DetailLayout,
} from "../_components/detail-page";
import { useMinimumLine, useSubjectScore } from "../exam/use-subject-score";
import { ReportProblemMenu } from "../feedback/content-feedback-menu";
import { LearnPageBar } from "../shell/learn-bar";
import { namesModules } from "./names-modules";
import { useAlsoIn } from "./shared-exams";
import { SubjectAside, hasSubjectDetails } from "./subject-aside";
import { SubjectChapters } from "./subject-chapters";
import { SubjectCovers } from "./subject-covers";
import { SubjectMatrix } from "./subject-matrix";
import { SubjectMore } from "./subject-more";
import { NotPlannedCallout, type SubjectActions } from "./subject-not-planned";
import { SubjectReadouts } from "./subject-readouts";
import { WriteBesideLesson, WriteBottomBar } from "./subject-write-bar";
import { SubjectWrittenPractice } from "./subject-written-practice";
import {
  SubjectWrittenScore,
  type WrittenSubject,
  findWrittenSubject,
} from "./subject-written-score";
import { hasWrittenStanding } from "./subject-written-standing";
import { type SyllabusSubject } from "./syllabus-types";
import { useExtraLabel } from "./use-extra-label";
import { useKnownLine } from "./use-subject-progress";

export type SubjectSyllabus = Pick<
  SyllabusView,
  | "examDocument"
  | "fromMaterial"
  | "goal"
  | "hasNotice"
  | "questionsSource"
  | "sharedExams"
  | "writtenPractice"
>;

type OriginSyllabus = Pick<
  SubjectSyllabus,
  "examDocument" | "fromMaterial" | "hasNotice" | "sharedExams"
>;

type SubjectHrefs = {
  /** A past written answer's page; without it the written part lists no answers. */
  answer?: (attemptId: string) => string;
  back: string;
  /** The name of the page `back` leads to, when it isn't All stages. */
  backLabel?: string;
  chapter: (chapterId: string) => string;
  /** An unfinished written task the learner asked for. */
  essay: (blockId: string) => string;
  mindMaps?: (subjectKey: string) => string;
};

/**
 * Where a subject comes from, when its name doesn't say: study the exam doesn't test, the exam
 * area it belongs to, or the learner's own material.
 */
function useOriginFact({
  subject,
  syllabus,
}: {
  subject: SyllabusSubject;
  syllabus: OriginSyllabus;
}): string | null {
  const t = useExtracted();
  const extraLabel = useExtraLabel();

  if (subject.extra) {
    return extraLabel({ document: syllabus.examDocument, hasNotice: Boolean(syllabus.hasNotice) });
  }

  if (subject.group) {
    return subject.group;
  }

  return subject.source === "notice" && syllabus.fromMaterial ? t("From your material") : null;
}

/**
 * What a written test adds to its subject's facts: how many questions it has, when it's more than
 * one, and the least to earn in it until an estimated score marks it on its own scale.
 */
function useWrittenFacts({
  subject,
  written,
}: {
  subject: SyllabusSubject;
  written: WrittenSubject | null;
}): { minimum: string | null; questions: string | null } {
  const t = useExtracted();
  const minimumLine = useMinimumLine();

  if (!written) {
    return { minimum: null, questions: null };
  }

  // A test that only has to be passed says its minimum where the others say their share.
  const saysMinimum = written.points.range !== null || Boolean(subject.qualifyingParts?.length);

  return {
    minimum: saysMinimum ? null : minimumLine(written.points),
    questions:
      written.questions && written.questions > 1
        ? t({
            description:
              "How many questions of an exam's written test are answered in writing, not by picking an option.",
            message: "{count, plural, one {# written question} other {# written questions}}",
            values: { count: written.questions },
          })
        : null,
  };
}

function SubjectFacts({
  subject,
  syllabus,
  written,
}: {
  subject: SyllabusSubject;
  syllabus: OriginSyllabus;
  written: WrittenSubject | null;
}) {
  const origin = useOriginFact({ subject, syllabus });
  const score = useSubjectScore()(subject);
  const { minimum, questions } = useWrittenFacts({ subject, written });
  const known = useKnownLine()({ subject, topicCount: subject.topics.length });
  const alsoIn = useAlsoIn({ sharedExams: syllabus.sharedExams, sharedWith: subject.sharedWith });

  const lead = written ? questions : !subject.qualifyingParts?.length && origin;
  const facts = [lead, ...score, minimum].filter((fact) => typeof fact === "string");

  return (
    <>
      {facts.length > 0 && (
        <DetailFacts>
          <FactSegments facts={facts} />
        </DetailFacts>
      )}
      {known && <DetailFacts className="pt-0 font-sans">{known}</DetailFacts>}
      {alsoIn && <DetailFacts className="pt-0 font-sans">{alsoIn}</DetailFacts>}
    </>
  );
}

/**
 * The subject's main action, pinned under the page: its next chapter to study, and writing once no
 * lesson is left or the exam only asks for it in writing.
 */
function SubjectBottomBar({
  actions,
  ask,
  hrefs,
  subject,
  written,
}: {
  actions: SubjectActions;
  ask?: React.ReactNode;
  hrefs: Pick<SubjectHrefs, "chapter" | "essay">;
  subject: SyllabusSubject;
  written: WrittenSubject | null;
}) {
  const next = subject.chapters.find((chapter) => chapter.state !== "done" && chapter.chapterId);
  const nextId = subject.notPlannedReason ? null : (next?.chapterId ?? null);

  const writing = written &&
    actions.write && { essayHref: hrefs.essay, write: actions.write, written };

  if (writing && !nextId) {
    return <WriteBottomBar ask={ask} {...writing} />;
  }

  if (!nextId && !ask) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions ask={ask}>
        {writing && <WriteBesideLesson {...writing} />}
        {nextId && (
          <DetailContinueLink href={hrefs.chapter(nextId)} started={subject.lessonsDone > 0} />
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

function SubjectHeader({
  subject,
  syllabus,
  written,
}: {
  subject: SyllabusSubject;
  syllabus: OriginSyllabus;
  written: WrittenSubject | null;
}) {
  return (
    <DetailHero>
      <DetailHeroText>
        <DetailTitle>{subject.shortName ?? subject.name}</DetailTitle>
        <SubjectFacts subject={subject} syllabus={syllabus} written={written} />
      </DetailHeroText>
    </DetailHero>
  );
}

export function SubjectScreen({
  actions,
  ask,
  hrefs,
  subject,
  syllabus,
}: {
  actions: SubjectActions;
  ask?: React.ReactNode;
  hrefs: SubjectHrefs;
  subject: SyllabusSubject;
  syllabus: SubjectSyllabus;
}) {
  const t = useExtracted();
  const written = findWrittenSubject({ practice: syllabus.writtenPractice, subject });
  const isModule = namesModules(syllabus.goal.kind);
  // No lesson teaches it: only writing moves its preparation, and there's nothing to draw a map of.
  const onlyWritten = subject.lessonsTotal === 0 ? written : null;

  return (
    <DetailLayout
      aside={
        (hasWrittenStanding(written) || hasSubjectDetails(subject, written)) && (
          <SubjectAside
            questionsSource={syllabus.questionsSource}
            subject={subject}
            written={written}
          />
        )
      }
      asideLabel={isModule ? t("About this module") : t("About this subject")}
      bar={
        <LearnPageBar
          back={{ href: hrefs.back, label: hrefs.backLabel ?? t("All stages") }}
          title={subject.shortName ?? subject.name}
        >
          <ReportProblemMenu
            label={isModule ? t("Module options") : t("Subject options")}
            screen="subject"
          />
        </LearnPageBar>
      }
      bottomBar={
        <SubjectBottomBar
          actions={actions}
          ask={ask}
          hrefs={hrefs}
          subject={subject}
          written={written}
        />
      }
      data-slot="subject"
    >
      <DetailAside>
        <SubjectHeader subject={subject} syllabus={syllabus} written={written} />
        {!hasWrittenStanding(onlyWritten) && <SubjectReadouts subject={subject} />}
        <NotPlannedCallout actions={actions} isModule={isModule} subject={subject} />
      </DetailAside>

      <DetailContent>
        <SubjectCovers covers={subject.covers} />

        {written && hrefs.answer && (
          <SubjectWrittenScore answerHref={hrefs.answer} written={written} />
        )}

        <SubjectChapters chapterHref={hrefs.chapter} chapters={subject.chapters} />

        <SubjectMore
          chapterHref={hrefs.chapter}
          fromMaterial={syllabus.fromMaterial}
          mindMapsHref={(!onlyWritten && hrefs.mindMaps?.(subject.key)) || null}
          subject={subject}
          written={written}
        >
          {onlyWritten && (
            <SubjectWrittenPractice
              actions={actions}
              practice={syllabus.writtenPractice}
              subject={subject}
            />
          )}
        </SubjectMore>

        <SubjectMatrix matrix={subject.matrix} />
      </DetailContent>
    </DetailLayout>
  );
}
