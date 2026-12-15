"use client";

import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import { BookOpenTextIcon, LanguagesIcon, NotebookTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailAside, DetailContent, DetailLayout } from "../../_components/detail-page";
import { Disclosure } from "../../_components/disclosure";
import { KindDot } from "../../_components/kind-tile";
import { LessonList } from "../../_components/lesson-list";
import { LessonSummaries } from "../../_components/lesson-summaries";
import { ListGroup, ListRowIcon } from "../../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { type TestOutStart, TestOutStartRow } from "../../_components/test-out-start-link";
import { type AreaPracticeOutcome } from "../../_utils/use-practice-run";
import { type CallStartOutcome } from "../conversation/use-call-start";
import { PracticeConversation } from "./practice-conversation";
import { UnitBar, UnitBottomBar, UnitHeader } from "./unit-header";
import { UnitMistakes } from "./unit-mistakes";
import { UnitPracticeRows } from "./unit-rows";
import { UnitGrammarTips, UnitObjectives, UnitWords } from "./unit-sections";

type LanguageUnitActions = {
  changeLessons?: (quote: string) => Promise<boolean>;
  practice: () => Promise<AreaPracticeOutcome>;
  startConversation: (minutes: number) => Promise<CallStartOutcome>;
  startTestOut: () => Promise<TestOutStart>;
};

type LanguageUnitHrefs = {
  back: string;
  lesson: (lessonId: string) => string;
  pattern: (patternId: string) => string;
  pronunciation: string;
  unit: (chapterId: string) => string;
};

const PRACTICE_TITLE_ID = "unit-practice-title";
const EXTRAS_TITLE_ID = "unit-extras-title";

function UnitExtras({
  renderLessonText,
  unit,
}: {
  renderLessonText: (text: string) => React.ReactNode;
  unit: LanguageUnitView;
}) {
  const t = useExtracted();
  const { grammarTips, summaries, words } = unit;

  if (grammarTips.length + words.count + summaries.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={EXTRAS_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={EXTRAS_TITLE_ID}>{t("For reference")}</PageSectionTitle>
      </PageSectionHeader>

      <ListGroup>
        {grammarTips.length > 0 && (
          <Disclosure
            aside={grammarTips.length}
            icon={
              <ListRowIcon>
                <BookOpenTextIcon />
              </ListRowIcon>
            }
            title={t("Grammar tips")}
          >
            <UnitGrammarTips renderText={renderLessonText} tips={grammarTips} />
          </Disclosure>
        )}

        {words.count > 0 && (
          <Disclosure
            aside={words.count}
            icon={
              <ListRowIcon>
                <LanguagesIcon />
              </ListRowIcon>
            }
            title={t("Words in this unit")}
          >
            <UnitWords words={words} />
          </Disclosure>
        )}

        {summaries.length > 0 && (
          <Disclosure
            icon={
              <ListRowIcon>
                <NotebookTextIcon />
              </ListRowIcon>
            }
            title={t("Unit summary")}
          >
            <LessonSummaries renderText={renderLessonText} summaries={summaries} />
          </Disclosure>
        )}
      </ListGroup>
    </PageSection>
  );
}

function UnitPractice({
  actions,
  hrefs,
  unit,
}: {
  actions: LanguageUnitActions;
  hrefs: LanguageUnitHrefs;
  unit: LanguageUnitView;
}) {
  const t = useExtracted();

  return (
    <PageSection aria-labelledby={PRACTICE_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={PRACTICE_TITLE_ID}>
          {t({
            description: "[noun] Name of a practice section, phase, block, or study step.",
            message: "Practice",
          })}
        </PageSectionTitle>
      </PageSectionHeader>

      <ListGroup>
        <PracticeConversation
          conversation={unit.conversation}
          onStart={actions.startConversation}
        />
        {unit.canTestOut && (
          <TestOutStartRow scope="unit" title={unit.unit.title} onStart={actions.startTestOut} />
        )}
        {unit.mistakes.length > 0 && (
          <Disclosure
            aside={unit.mistakes.length}
            icon={<KindDot kind="mistakes" />}
            title={t("Your mistakes")}
          >
            <UnitMistakes mistakes={unit.mistakes} />
          </Disclosure>
        )}
        <UnitPracticeRows hrefs={hrefs} pattern={unit.pattern} pronunciation={unit.pronunciation} />
      </ListGroup>
    </PageSection>
  );
}

export function LanguageUnitScreen({
  actions,
  ask,
  hrefs,
  renderLessonText,
  unit,
  upNext = false,
}: {
  actions: LanguageUnitActions;
  ask?: React.ReactNode;
  hrefs: LanguageUnitHrefs;
  renderLessonText: (text: string) => React.ReactNode;
  unit: LanguageUnitView;
  upNext?: boolean;
}) {
  const t = useExtracted();

  return (
    <DetailLayout
      aside={
        <>
          <UnitPractice actions={actions} hrefs={hrefs} unit={unit} />
          <UnitExtras renderLessonText={renderLessonText} unit={unit} />
        </>
      }
      asideLabel={t("About this unit")}
      bar={<UnitBar backHref={hrefs.back} view={unit} />}
      bottomBar={
        <UnitBottomBar
          ask={ask}
          lessonHref={hrefs.lesson}
          onPractice={actions.practice}
          unitHref={hrefs.unit}
          view={unit}
        />
      }
      data-slot="language-unit"
    >
      <DetailAside>
        <UnitHeader view={unit} />
      </DetailAside>

      <DetailContent>
        {unit.lessons.length > 0 && (
          <LessonList
            change={unit.lessonChange}
            onChange={actions.changeLessons}
            unit
            lessonHref={hrefs.lesson}
            lessons={unit.lessons}
            upNext={upNext}
          />
        )}
        <UnitObjectives view={unit} />
      </DetailContent>
    </DetailLayout>
  );
}
