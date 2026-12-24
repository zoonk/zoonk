import { Faces } from "@/components/app/faces";
import { getRequirementPath } from "@/lib/required-paths";
import { type ShownProof, getProofFilePath } from "@/lib/shown-proof";
import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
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
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FileRecords } from "./file-records";
import { InspectorLinks, ShareProof } from "./inspector-links";
import { LawIcon } from "./law-icon";
import { useWhatRecordsShow } from "./proof-document";
import { ProofFilters } from "./proof-filters";
import { useMissingGroups } from "./whats-left";

const FACES = 4;

type Links = React.ComponentProps<typeof InspectorLinks>["links"];

function MissingRow({
  company,
  training: { cardId, id, missing, title },
}: {
  company: string;
  training: InspectorFile["trainings"][number];
}) {
  const { left, nothingYet } = useMissingGroups(missing);
  const people = nothingYet.map(({ name }, index) => ({ id: `${index}-${name}`, name }));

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
        <Faces more={people.length - FACES} people={people.slice(0, FACES)} />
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
          message: "Missing",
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

/** What an inspector gets, before it leaves: who's missing first, then what each record shows. */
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
  links: Links;
  shown: ShownProof;
  today: string;
  trainings: readonly { id: string; title: string }[];
}) {
  const t = useExtracted();
  const shows = useWhatRecordsShow();
  const withRecords = file.trainings.filter(({ records }) => records.length > 0);

  return (
    <>
      <ProofFilters company={company} shown={shown} today={today} trainings={trainings} />
      <MissingRows company={company} trainings={file.trainings} />
      <PageSection className="gap-6">
        <div className="flex flex-col gap-1">
          <PageSectionTitle>
            {t({
              description: "Over the records of training that go in a file for an inspector.",
              message: "In the file",
            })}
          </PageSectionTitle>
          <p className="text-muted-foreground max-w-prose text-sm">{shows}</p>
        </div>
        {withRecords.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {t({
              description: "In proof of training, under one nobody took in the years asked for.",
              message: "No records in this time",
            })}
          </p>
        )}
        {withRecords.map(({ id, records, title }) => (
          <PageSection key={id}>
            <PageSectionHeader>
              <PageSectionTitle>{title}</PageSectionTitle>
              <PageSectionDetail>
                {t("{count, plural, one {# record} other {# records}}", { count: records.length })}
              </PageSectionDetail>
            </PageSectionHeader>
            <FileRecords company={company} records={records} title={title} today={today} />
          </PageSection>
        ))}
      </PageSection>
      {links.length > 0 && <InspectorLinks company={company} links={links} />}
      <BottomBar>
        <BottomBarActions secondary={<ShareProof company={company} shown={shown} />}>
          <LearnLink
            className={buttonVariants({ size: "xl" })}
            href={getProofFilePath(company, shown)}
          >
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            {t({
              description: "[button] Opens the whole file of training records, to save or print.",
              message: "Download",
            })}
          </LearnLink>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
