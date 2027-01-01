import { type ShownProof, getProofFilePath, getProofPath } from "@/lib/shown-proof";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { FileRecords } from "./file-records";
import { InspectorLinks, ShareProof } from "./inspector-links";
import { MissingRow } from "./missing-row";
import { DoneDuties, Missing, NoRecords } from "./proof-document";

type Kept = InspectorFile["trainings"][number];
type Training = { id: string; picture: LessonIcon | null; title: string };

const listMissing = ({ missing }: Kept) => missing.filter(({ excused }) => !excused);

/** People, so somebody with a record of each year counts once. */
function KeptMeter({ kept }: { kept: Kept }) {
  const done = new Set(kept.records.map(({ name }) => name)).size;
  return <PeopleMeter done={done} total={done + listMissing(kept).length} />;
}

function useKeptWords() {
  const t = useExtracted();

  return {
    countMissing: (kept: Kept): string => {
      const count = listMissing(kept).length;

      return count > 0
        ? t({
            description:
              "How many people have no record of a training they have to take, before its records go to an inspector.",
            message: "{count, number} missing",
            values: { count },
          })
        : "";
    },
    countRecords: ({ records }: Kept): string =>
      records.length > 0
        ? t("{count, plural, one {# record} other {# records}}", { count: records.length })
        : "",
  };
}

/** What's in the file, a training a row. One opens to its records, where a wrong one is corrected. */
function KeptTrainings({
  company,
  kept,
  shown,
  trainings,
}: {
  company: string;
  kept: readonly Kept[];
  shown: ShownProof;
  trainings: readonly Training[];
}) {
  const { countMissing, countRecords } = useKeptWords();

  return (
    <ListGroup>
      {kept.map((one) => {
        const { id, isLoose, title } = one;
        const [missing, records] = [countMissing(one), countRecords(one)];

        return (
          <PictureRow
            key={id}
            open={{
              href: getProofPath(company, {
                ...shown,
                ...(isLoose ? { looseTitle: title } : { trainingIds: [id] }),
              }),
            }}
            picture={
              isLoose
                ? getSticker("certificate")
                : trainings.find((training) => training.id === id)?.picture
            }
            title={title}
          >
            <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
              <KeptMeter kept={one} />
              <span>
                {records}
                {records && missing && ", "}
                {missing && <span className="text-foreground">{missing}</span>}
              </span>
            </span>
          </PictureRow>
        );
      })}
    </ListGroup>
  );
}

function OneTraining({ company, kept, today }: { company: string; kept: Kept; today: string }) {
  const { countMissing, countRecords } = useKeptWords();
  const { cardId, duties, missing, records, title } = kept;
  const missingWords = countMissing(kept);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle className="wrap-anywhere">{title}</PageSectionTitle>
        <PageSectionDetail>{countRecords(kept)}</PageSectionDetail>
      </PageSectionHeader>
      {missingWords && (
        <MissingRow title={title} words={missingWords}>
          <Missing missing={missing} />
        </MissingRow>
      )}
      <DoneDuties cardId={cardId} duties={duties} />
      {records.length === 0 && <NoRecords />}
      <FileRecords company={company} records={records} title={title} today={today} />
    </PageSection>
  );
}

export function InspectorView({
  company,
  file,
  links,
  shown,
  today,
  trainings,
}: {
  company: string;
  file: InspectorFile;
  links: React.ComponentProps<typeof InspectorLinks>["links"];
  shown: ShownProof;
  today: string;
  trainings: readonly Training[];
}) {
  const t = useExtracted();
  const isOne = shown.looseTitle !== undefined || shown.trainingIds !== undefined;
  const { from, team, trainings: all } = file;

  // Whatever the file holds, as an inspector reads it, whoever is missing included.
  const kept = isOne
    ? all
    : all.filter(
        ({ duties, missing, records }) => duties.length + missing.length + records.length > 0,
      );

  return (
    <>
      {kept.length === 0 && <NoRecords />}
      {isOne ? (
        kept.map((one) => <OneTraining company={company} kept={one} key={one.id} today={today} />)
      ) : (
        <KeptTrainings company={company} kept={kept} shown={shown} trainings={trainings} />
      )}
      {links.length > 0 && <InspectorLinks company={company} links={links} />}
      <BottomBar>
        <BottomBarActions
          secondary={
            <ShareProof
              company={company}
              shown={shown}
              shows={{ from, team, training: isOne ? (all[0]?.title ?? null) : null }}
            />
          }
        >
          <EnterLink href={getProofFilePath({ company, shown })}>
            {t({
              description:
                "A button. Opens the whole file of training records, to print it or save it.",
              message: "Print or save",
            })}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
