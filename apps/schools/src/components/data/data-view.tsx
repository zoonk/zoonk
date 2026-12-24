import { getZoonkUrl } from "@/components/site/site-links";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolData } from "@zoonk/core/schools/data/get-data";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ArrowUpRightIcon, BuildingIcon, MapPinIcon, UserIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Holds } from "./holds";
import { HowLong } from "./how-long";
import { TakeRecordsRow } from "./take-records-row";

/** Where the records are, how long each kind stays, and how to take them any day. */
export async function DataView({ schoolId }: { schoolId: string }) {
  const [t, answer, privacy] = await Promise.all([
    getExtracted(),
    getSchoolData({ schoolId }),
    getZoonkUrl("/privacy"),
  ]);

  const { holds, keeps } = readyOrMissing(answer);

  return (
    <div className="flex flex-col gap-10">
      <PageSection>
        <PageSectionTitle>{t("Take your records")}</PageSectionTitle>
        <ListGroup>
          <TakeRecordsRow title={t("Download everything")} whose={{ schoolId }}>
            {t("A page for each student, their files, and spreadsheets.")}
          </TakeRecordsRow>
          <ListRowLink href="/people">
            <ListRowIcon>
              <UserIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("One student’s records")}</ListRowTitle>
              <ListRowDescription>
                {t("When a family asks. It’s at the end of the student’s page.")}
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("How long it stays")}</PageSectionTitle>
        <HowLong keeps={keeps} />
      </PageSection>
      {holds && <Holds holds={holds} schoolId={schoolId} />}
      <PageSection>
        <PageSectionTitle>{t("Where it is")}</PageSectionTitle>
        <ListGroup>
          <ListRow>
            <ListRowIcon>
              <MapPinIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Kept in the United States")}</ListRowTitle>
            </ListRowContent>
          </ListRow>
          <a className={LIST_ROW_INTERACTIVE_CLASS} href={privacy}>
            <ListRowIcon>
              <BuildingIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Companies that help us run it")}</ListRowTitle>
            </ListRowContent>
            <ArrowUpRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 self-center"
            />
          </a>
        </ListGroup>
      </PageSection>
    </div>
  );
}

export function DataViewSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-10">
      {["w-28", "w-32"].map((width) => (
        <div className="flex flex-col gap-6" key={width}>
          <Skeleton className={`${width} h-4 rounded-sm`} />
          <Skeleton className="h-5 w-full rounded-sm" />
          <Skeleton className="h-5 w-full rounded-sm" />
        </div>
      ))}
    </div>
  );
}
