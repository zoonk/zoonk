import { getViewerDay } from "@/lib/viewer-day";
import { type BrandChangeRow } from "@zoonk/core/brands/changes/list-brand-changes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getReviewWords } from "@zoonk/learner-web/brands/review-words";
import { findChangedSentence } from "@zoonk/review/compare-text";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { getExtracted } from "next-intl/server";
import { UndoChange } from "./undo-change";

const STAFF = { image: null, name: "Zoonk" };

/** What changed comes first, then on what and by whom. */
async function RowWords({ change }: { change: BrandChangeRow }) {
  const [t, words] = await Promise.all([getExtracted(), getReviewWords()]);
  const { changed, firstWords, kind, setting, via } = change;
  const [first, ...others] = changed;
  const person = change.proposer ?? STAFF;
  const thing = first?.title ?? (first && words.units[first.unit]) ?? t("Company details");
  const name = via ? t("{name} via {tool}", { name: person.name, tool: via }) : person.name;

  const kinds = {
    archived: t({ description: "Taken away from learners.", message: "Archived" }),
    created: t({ description: "Something new was made.", message: "Added" }),
    merged: t({ description: "Two problems count as one now.", message: "Merged" }),
    order: t("New order"),
    release: t({ description: "A new version of a company's product.", message: "New release" }),
    removed: t({ description: "Taken out of something.", message: "Removed" }),
    restored: t({ description: "Brought back after it was archived.", message: "Brought back" }),
    rewrite: t({ description: "A lesson that is written again.", message: "New version" }),
    separated: t({ description: "Two problems no longer count as one.", message: "Separated" }),
  };

  const things =
    others.length > 0
      ? t("{thing} and {count, plural, one {# more} other {# more}}", {
          count: others.length,
          thing,
        })
      : thing;

  const title = firstWords
    ? findChangedSentence({ after: firstWords.after ?? "", before: firstWords.before ?? "" })
    : things;

  const detail =
    setting && (words.values[setting.part]?.[setting.value ?? ""] ?? words.parts[setting.part]);

  const what = kind ? kinds[kind] : !firstWords && detail;
  const facts = [title !== things && things, what, name].filter(Boolean);

  return (
    <>
      <ListRowLeading>
        <PersonAvatar person={person} size="default" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
        <ListRowDescription>{facts.join(FACT_SEPARATOR)}</ListRowDescription>
      </ListRowContent>
    </>
  );
}

async function ChangeDate({ at }: Pick<BrandChangeRow, "at">) {
  const day = await getViewerDay();
  return day(at, { day: "numeric", month: "short" });
}

/** What waits for someone, each opening its review. */
export async function WaitingChanges({ changes }: { changes: BrandChangeRow[] }) {
  const t = await getExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Waiting for approval")}</PageSectionTitle>
      <ListGroup>
        {changes.map((change) => (
          <ListRowLink href={`/dashboard/changes/${change.batchId}`} key={change.id}>
            <RowWords change={change} />
            <ListRowTrailing>
              <ChangeDate at={change.at} />
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}

async function Outcome({ change }: { change: BrandChangeRow }) {
  const t = await getExtracted();
  const statuses = new Set(change.statuses);

  if (change.undone) {
    return t({ description: "A change someone took back later.", message: "Undone" });
  }

  if (statuses.has("applied")) {
    return <ChangeDate at={change.at} />;
  }

  if (statuses.has("withdrawn")) {
    return t("Taken back");
  }

  return statuses.has("rejected") ? t("Turned down") : t("Not published");
}

/** What happened, each opening what it changed. One that's live can be undone from here. */
export async function PastChanges({
  canUndo,
  changes,
}: {
  canUndo: boolean;
  changes: BrandChangeRow[];
}) {
  const t = await getExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Past changes")}</PageSectionTitle>
      <ListGroup>
        {changes.map((change) => {
          const content = (
            <>
              <RowWords change={change} />
              <ListRowTrailing className="font-sans">
                <Outcome change={change} />
              </ListRowTrailing>
            </>
          );

          return change.batchId ? (
            <ListRowLinkWithAction
              action={
                canUndo && change.canUndo ? (
                  <UndoChange target={{ batchId: change.batchId }} />
                ) : null
              }
              href={`/dashboard/changes/${change.batchId}`}
              key={change.id}
            >
              {content}
            </ListRowLinkWithAction>
          ) : (
            <ListRow key={change.id}>{content}</ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}
