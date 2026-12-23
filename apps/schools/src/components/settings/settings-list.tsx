import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { FileTextIcon, SchoolIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { getLeftOut, getPlanName } from "./plan-words";

/** The plan it has, and what that leaves out: the one place anybody at the school reads it. */
async function ContractRow({ schoolId }: { schoolId: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getSchoolContract({ schoolId })]);

  if (answer.status !== "ready") {
    return null;
  }

  const { ends, plan } = answer.data;
  const [name, leftOut] = await Promise.all([getPlanName(plan), getLeftOut(plan)]);

  return (
    <ListRowLink href="/settings/contract">
      <ListRowIcon>
        <FileTextIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{t("Contract")}</ListRowTitle>
        <ListRowDescription>
          {ends ? t("Your plan ended") : [name, leftOut].filter(Boolean).join(". ")}
        </ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

export function SettingsList({
  areas,
  school,
}: {
  areas: SchoolAreas;
  school: { id: string; name: string };
}) {
  return (
    <ListGroup>
      {areas.settings === "change" && (
        <ListRowLink href="/settings/school">
          <ListRowIcon>
            <SchoolIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{school.name}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
      {areas.money && <ContractRow schoolId={school.id} />}
    </ListGroup>
  );
}

export function SettingsListSkeleton() {
  return (
    <div aria-hidden="true" className="flex h-14 items-center gap-3">
      <Skeleton className="size-5 rounded-md" />
      <Skeleton className="h-4 w-40 rounded-sm" />
    </div>
  );
}
