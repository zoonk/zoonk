import { getZoonkUrl } from "@/components/site/site-links";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolData } from "@zoonk/core/schools/data/get-data";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { RowOutside } from "@zoonk/ui/components/row-chevron";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { BuildingIcon, MapPinIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Holds } from "./holds";
import { HowLong } from "./how-long";
import { OneStudentRow } from "./one-student-row";
import { TakeRecordsRow } from "./take-records-row";

/** Where the records are, how long each kind stays, and how to take them any day. */
export async function DataView({
  hasFamilies,
  keepsRecords,
  schoolId,
}: {
  hasFamilies: boolean;
  /** False in a practice space, whose students have no records to give a family. */
  keepsRecords: boolean;
  schoolId: string;
}) {
  const [t, answer, privacy] = await Promise.all([
    getExtracted(),
    getSchoolData({ schoolId }),
    getZoonkUrl("/privacy"),
  ]);

  const { holds, keeps } = readyOrMissing(answer);

  return (
    <div className="flex flex-col gap-9">
      <PageSection>
        <PageSectionTitle>{t("Take your records")}</PageSectionTitle>
        <ListGroup>
          <TakeRecordsRow title={t("Download everything")} whose={{ schoolId }}>
            {t("A page for each student, their files, and spreadsheets.")}
          </TakeRecordsRow>
          {keepsRecords && <OneStudentRow hasFamilies={hasFamilies} schoolId={schoolId} />}
        </ListGroup>
      </PageSection>
      <QuietDisclosure label={t("How long we keep records and why")}>
        <HowLong keeps={keeps} />
      </QuietDisclosure>
      {holds && <Holds holds={holds} schoolId={schoolId} />}
      <QuietDisclosure label={t("Where we keep records")}>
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
            <RowOutside />
          </a>
        </ListGroup>
      </QuietDisclosure>
    </div>
  );
}

export function DataViewSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-9">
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
