import { canSeeContract } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { ContractRow } from "./contract-row";
import { SettingsRows } from "./settings-rows";

/** Each page of the settings this person may open. */
export function SettingsList({
  areas,
  school,
}: {
  areas: SchoolAreas;
  school: { id: string; name: string };
}) {
  return (
    <ListGroup>
      <SettingsRows areas={areas} schoolName={school.name} />
      {canSeeContract(areas) && <ContractRow schoolId={school.id} />}
    </ListGroup>
  );
}
