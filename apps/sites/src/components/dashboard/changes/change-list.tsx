import { CHANGE_ACTIONS } from "@/lib/dashboard/editor-actions";
import { getViewerDay } from "@/lib/viewer-day";
import { type BrandChangeRow } from "@zoonk/core/brands/changes/list-brand-changes";
import { UndoChange } from "@zoonk/editor/changes/undo-change";
import { useChangeKindWords } from "@zoonk/editor/changes/use-change-kind-words";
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
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

type ChangedWords = NonNullable<BrandChangeRow["firstWords"]>;

const STAFF = { image: null, name: "Zoonk" };

/** Comparing texts reads the clock, which a page drawn before its press can do only inside a cache. */
async function readChangedSentence({ after, before }: ChangedWords): Promise<string> {
  "use cache: private";

  return findChangedSentence({ after: after ?? "", before: before ?? "" });
}

/** What changed comes first, then on what and by whom. */
async function RowWords({ change }: { change: BrandChangeRow }) {
  const [words, sentence] = await Promise.all([
    getReviewWords(),
    change.firstWords && readChangedSentence(change.firstWords),
  ]);

  return <RowText change={change} sentence={sentence} words={words} />;
}

function RowText({
  change,
  sentence,
  words,
}: {
  change: BrandChangeRow;
  /** The sentence that changed; null for one that changes no words. */
  sentence: string | null;
  words: Awaited<ReturnType<typeof getReviewWords>>;
}) {
  const t = useExtracted();
  const kinds = useChangeKindWords();
  const { changed, firstWords, kind, setting, via } = change;
  const [first, ...others] = changed;
  const person = change.proposer ?? STAFF;
  const thing = first?.title ?? (first && words.units[first.unit]) ?? t("Company details");
  const name = via ? t("{name} via {tool}", { name: person.name, tool: via }) : person.name;

  const things =
    others.length > 0
      ? t("{thing} and {count, plural, one {# more} other {# more}}", {
          count: others.length,
          thing,
        })
      : thing;

  const title = sentence ?? things;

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
                  <UndoChange actions={CHANGE_ACTIONS} target={{ batchId: change.batchId }} />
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
