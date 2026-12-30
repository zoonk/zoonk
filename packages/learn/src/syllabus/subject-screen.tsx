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
import { useSubjectScore } from "../exam/use-subject-score";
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
import { WriteBottomBar, useWrittenFacts } from "./subject-write-bar";
import { SubjectWrittenPractice } from "./subject-written-practice";
import {
  SubjectWrittenScore,
  type WrittenSubject,
  findWrittenSubject,
} from "./subject-written-score";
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
  const writtenFacts = useWrittenFacts(written ?? {});
  const known = useKnownLine()({ subject, topicCount: subject.topics.length });
  const alsoIn = useAlsoIn({ sharedExams: syllabus.sharedExams, sharedWith: subject.sharedWith });

  const info = written
    ? writtenFacts
    : [origin].filter((fact) => fact && !subject.qualifyingParts?.length);

  const facts = [...info, ...score];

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

/** The subject's main action, pinned under the page: its next chapter to study. */
function SubjectBottomBar({
  ask,
  chapterHref,
  subject,
}: {
  ask?: React.ReactNode;
  chapterHref: (chapterId: string) => string;
  subject: SyllabusSubject;
}) {
  const next = subject.chapters.find((chapter) => chapter.state !== "done" && chapter.chapterId);
  const nextId = subject.notPlannedReason ? null : (next?.chapterId ?? null);

  if (!nextId && !ask) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions ask={ask}>
        {nextId && (
          <DetailContinueLink href={chapterHref(nextId)} started={subject.lessonsDone > 0} />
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

  return (
    <DetailLayout
      aside={
        (written || hasSubjectDetails(subject, written)) && (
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
        written && actions.write ? (
          <WriteBottomBar
            ask={ask}
            essayHref={hrefs.essay}
            write={actions.write}
            written={written}
          />
        ) : (
          <SubjectBottomBar ask={ask} chapterHref={hrefs.chapter} subject={subject} />
        )
      }
      data-slot="subject"
    >
      <DetailAside>
        <SubjectHeader subject={subject} syllabus={syllabus} written={written} />
        {/* A written part's headline is its estimated points: lessons are a small part of its time. */}
        {!written && <SubjectReadouts subject={subject} />}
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
          mindMapsHref={hrefs.mindMaps?.(subject.key) ?? null}
          subject={subject}
        >
          <SubjectWrittenPractice
            actions={actions}
            practice={syllabus.writtenPractice}
            subject={subject}
          />
        </SubjectMore>

        <SubjectMatrix matrix={subject.matrix} />
      </DetailContent>
    </DetailLayout>
  );
}
