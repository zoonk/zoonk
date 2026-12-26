import { getRequirementPath } from "@/lib/required-paths";
import { type ShownProof, getProofFilePath } from "@/lib/shown-proof";
import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { FileRecords } from "./file-records";
import { InspectorLinks, ShareProof } from "./inspector-links";
import { LawIcon } from "./law-icon";
import { DoneDuties } from "./proof-document";
import { ProofFilters } from "./proof-filters";
import { useMissingGroups } from "./whats-left";

type Links = React.ComponentProps<typeof InspectorLinks>["links"];

function MissingRow({
  company,
  training: { cardId, id, missing, title },
}: {
  company: string;
  training: InspectorFile["trainings"][number];
}) {
  const { left, nothingYet } = useMissingGroups(missing);
  const t = useExtracted();

  return (
    <ListRowLink href={getRequirementPath(company, id)}>
      <ListRowIcon>
        <LawIcon cardId={cardId} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {left.map(({ label }) => (
          <ListRowDescription key={label}>{label}</ListRowDescription>
        ))}
      </ListRowContent>
      <ListRowTrailing className="shrink-0">
        {nothingYet.length > 0 &&
          t("{count, plural, one {# person} other {# people}}", { count: nothingYet.length })}
      </ListRowTrailing>
    </ListRowLink>
  );
}

function MissingRows({
  company,
  trainings,
}: { company: string } & Pick<InspectorFile, "trainings">) {
  const t = useExtracted();
  const missing = trainings.filter((training) => training.missing.some(({ excused }) => !excused));

  if (missing.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over trainings that some people still have to take.",
          message: "Still to do",
        })}
      </PageSectionTitle>
      <ListGroup>
        {missing.map((training) => (
          <MissingRow company={company} key={training.id} training={training} />
        ))}
      </ListGroup>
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
  links: Links;
  shown: ShownProof;
  today: string;
  trainings: readonly { id: string; title: string }[];
}) {
  const t = useExtracted();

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
      <MissingRows company={company} trainings={file.trainings} />
      <PageSection className="gap-6">
        <PageSectionTitle>
          {t({
            description: "Over the records of training that go in a file for an inspector.",
            message: "In the file",
          })}
        </PageSectionTitle>
        {kept.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {t({
              description: "In proof of training, under one nobody took in the years asked for.",
              message: "No records in this time",
            })}
          </p>
        )}
        {kept.map(({ cardId, duties, id, records, title }) => (
          <PageSection key={id}>
            <PageSectionHeader>
              <PageSectionTitle className="wrap-anywhere">{title}</PageSectionTitle>
              <PageSectionDetail>
                {t("{count, plural, one {# record} other {# records}}", { count: records.length })}
              </PageSectionDetail>
            </PageSectionHeader>
            <DoneDuties cardId={cardId} duties={duties} />
            <FileRecords company={company} records={records} title={title} today={today} />
          </PageSection>
        ))}
      </PageSection>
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
