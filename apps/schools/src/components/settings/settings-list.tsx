import { canChangeRules, canSeeContract } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { getSchoolTools } from "@zoonk/core/schools/settings/get-settings";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { ContractRow } from "./contract-row";
import { SettingsRows } from "./settings-rows";

/** A teacher alone has no tools to turn off. */
async function hasTools(schoolId: string): Promise<boolean> {
  const answer = await getSchoolTools({ schoolId });
  return answer.status === "ready" && answer.data.tools.length > 0;
}

/** Each page of the settings this person may open. */
export async function SettingsList({
  areas,
  school,
}: {
  areas: SchoolAreas;
  school: { id: string; name: string };
}) {
  const choosesTools = canChangeRules(areas) && (await hasTools(school.id));

  return (
    <ListGroup>
      <SettingsRows areas={areas} hasTools={choosesTools} schoolName={school.name} />
      {canSeeContract(areas) && <ContractRow schoolId={school.id} />}
    </ListGroup>
  );
}
