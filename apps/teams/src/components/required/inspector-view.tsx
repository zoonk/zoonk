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
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { FileRecords } from "./file-records";
import { InspectorLinks, ShareProof } from "./inspector-links";
import { DoneDuties } from "./proof-document";
import { ProofFilters } from "./proof-filters";

type Kept = InspectorFile["trainings"][number];
type Training = { id: string; picture: LessonIcon | null; title: string };

function useRecordCount(): (records: Kept["records"]) => string {
  const t = useExtracted();

  return (records) =>
    t("{count, plural, one {# record} other {# records}}", { count: records.length });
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
  const countOf = useRecordCount();

  return (
    <ListGroup>
      {kept.map(({ id, isLoose, records, title }) => (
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
          {countOf(records)}
        </PictureRow>
      ))}
    </ListGroup>
  );
}

function OneTraining({
  company,
  kept: { cardId, duties, records, title },
  today,
}: {
  company: string;
  kept: Kept;
  today: string;
}) {
  const countOf = useRecordCount();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle className="wrap-anywhere">{title}</PageSectionTitle>
        <PageSectionDetail>{countOf(records)}</PageSectionDetail>
      </PageSectionHeader>
      <DoneDuties cardId={cardId} duties={duties} />
      <FileRecords company={company} records={records} title={title} today={today} />
    </PageSection>
  );
}

export function InspectorView({
  company,
  file,
  groups,
  links,
  shown,
  today,
  trainings,
}: {
  company: string;
  file: InspectorFile;
  groups: React.ComponentProps<typeof ProofFilters>["groups"];
  links: React.ComponentProps<typeof InspectorLinks>["links"];
  shown: ShownProof;
  today: string;
  trainings: readonly Training[];
}) {
  const t = useExtracted();
  const isOne = shown.looseTitle !== undefined || shown.trainingIds !== undefined;

  const kept = file.trainings.filter(
    ({ duties, records }) => duties.length > 0 || records.length > 0,
  );

  return (
    <>
      <ProofFilters
        company={company}
        groups={groups}
        shown={shown}
        today={today}
        trainings={trainings}
      />
      {kept.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "In proof of training, under one nobody took in the years asked for.",
            message: "No records in this time",
          })}
        </p>
      )}
      {isOne ? (
        kept.map((one) => <OneTraining company={company} kept={one} key={one.id} today={today} />)
      ) : (
        <KeptTrainings company={company} kept={kept} shown={shown} trainings={trainings} />
      )}
      {links.length > 0 && <InspectorLinks company={company} links={links} />}
      <BottomBar>
        <BottomBarActions secondary={<ShareProof company={company} shown={shown} />}>
          <EnterLink href={getProofFilePath(company, shown)}>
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
