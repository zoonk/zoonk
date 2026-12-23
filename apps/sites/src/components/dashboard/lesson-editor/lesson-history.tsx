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
import { ChangedText } from "@zoonk/review/changed-text";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { UndoChange } from "../changes/undo-change";
import { useViewerDay } from "../use-viewer-day";

const STAFF = { image: null, name: "Zoonk" };

/** What changed in this lesson before, each with its way back. */
export function LessonHistory({ canUndo, history }: { canUndo: boolean; history: LessonChange[] }) {
  const t = useExtracted();
  const day = useViewerDay();
  const shown = history.filter((change) => change.lines.length > 0);

  return shown.length > 0 ? (
    <PageSection>
      <PageSectionTitle>{t("Past changes")}</PageSectionTitle>
      <ListGroup>
        {shown.map(({ at, id, lines, proposer, undone }) => {
          const person = proposer ?? STAFF;
          const date = day(at, { day: "numeric", month: "short" });
          const [first] = lines;

          return (
            <ListRow key={id}>
              <ListRowLeading>
                <PersonAvatar person={person} size="default" />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{first && <ChangedText {...first} isBrief />}</ListRowTitle>
                <ListRowDescription>{[person.name, date].join(FACT_SEPARATOR)}</ListRowDescription>
              </ListRowContent>
              {undone && (
                <ListRowTrailing className="font-sans">
                  {t({ description: "A change someone took back later.", message: "Undone" })}
                </ListRowTrailing>
              )}
              {canUndo && !undone && (
                <span className="self-center">
                  <UndoChange target={{ fixId: id }} />
                </span>
              )}
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  ) : null;
}
