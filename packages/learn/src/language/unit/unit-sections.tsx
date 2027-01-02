"use client";

import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { useExtracted } from "next-intl";
import { isEveryLessonDone } from "../../_components/lessons-meter";
import {
  LIST_ROW_CLASS,
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "../../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { GrammarTipSteps } from "../grammar-tip/grammar-tip-steps";
import { CanDoMark } from "../progress/can-do-list";

const SHOWN_OBJECTIVES = 3;

export function UnitObjectives({ view }: { view: LanguageUnitView }) {
  const t = useExtracted();
  const { lessons, unit } = view;
  const finished = isEveryLessonDone(lessons);

  if (unit.objectives.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby="unit-objectives">
      <PageSectionHeader>
        <PageSectionTitle id="unit-objectives">
          {finished ? t("I can already…") : t("By the end of this unit")}
        </PageSectionTitle>
      </PageSectionHeader>
      <ListGroup as="ul">
        {unit.objectives.slice(0, SHOWN_OBJECTIVES).map((objective) => (
          <li className={LIST_ROW_CLASS} key={objective}>
            <ListRowLeading>
              <CanDoMark done={finished} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className={cn("font-normal", !finished && "text-muted-foreground")}>
                {objective}
              </ListRowTitle>
            </ListRowContent>
          </li>
        ))}
      </ListGroup>
    </PageSection>
  );
}

export function UnitGrammarTips({
  renderText,
  tips,
}: {
  renderText: (text: string) => React.ReactNode;
  tips: LanguageUnitView["grammarTips"];
}) {
  return (
    <ul className="flex flex-col gap-6">
      {tips.map((tip) => (
        <li className="flex flex-col gap-2" key={tip.title}>
          <h3 className="text-sm font-semibold">{tip.title}</h3>
          {tip.tip ? (
            <GrammarTipSteps size="row" tip={tip.tip} />
          ) : (
            <div className="text-foreground text-sm">{renderText(tip.text)}</div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function UnitWords({ words }: { words: LanguageUnitView["words"] }) {
  const t = useExtracted();
  const more = words.count - words.sample.length;

  return (
    <p className="text-muted-foreground text-sm">
      {words.sample.map((word) => isolateRightToLeft(word)).join(FACT_SEPARATOR)}
      {more > 0 && ` ${t("and {count, number} more", { count: more })}`}
    </p>
  );
}
