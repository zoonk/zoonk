"use client";

import { type LessonChange } from "@zoonk/core/brands/courses/get-brand-lesson";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { ChangedText } from "@zoonk/review/changed-text";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { type ChangeActions } from "../changes/change-actions";
import { UndoChange } from "../changes/undo-change";
import { useChangeKindWords } from "../changes/use-change-kind-words";

const STAFF = { image: null, name: "Zoonk" };

/** What changed in this lesson before, each with its way back. */
export function LessonHistory({
  actions,
  canUndo,
  history,
}: {
  actions: ChangeActions;
  canUndo: boolean;
  history: LessonChange[];
}) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const kinds = useChangeKindWords();
  const shown = history.filter((change) => change.lines.length > 0 || change.kind);

  return shown.length > 0 ? (
    <PageSection>
      <PageSectionTitle>{t("Past changes")}</PageSectionTitle>
      <ListGroup>
        {shown.map(({ at, id, kind, lines, proposer, undone }) => {
          const person = proposer ?? STAFF;
          const date = day(at);
          const [first] = lines;

          return (
            <ListRow key={at + person.name}>
              <ListRowLeading>
                <PersonAvatar person={person} size="default" />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>
                  {first ? <ChangedText {...first} isBrief /> : kind && kinds[kind]}
                </ListRowTitle>
                <ListRowDescription>{[person.name, date].join(FACT_SEPARATOR)}</ListRowDescription>
              </ListRowContent>
              {undone && (
                <ListRowTrailing className="font-sans">
                  {t({ description: "A change someone took back later.", message: "Undone" })}
                </ListRowTrailing>
              )}
              {canUndo && !undone && (
                <span className="self-center">
                  <UndoChange actions={actions} target={id} />
                </span>
              )}
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  ) : null;
}
