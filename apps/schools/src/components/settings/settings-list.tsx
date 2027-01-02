import { canSeeContract } from "@/lib/can-open";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { Suspense } from "react";
import { ContractRow } from "./contract-row";
import { groupSettings } from "./group-settings";
import { SettingsRows } from "./settings-rows";
import { TownRow } from "./town-row";

/** Each page of the settings this person may open. */
export function SettingsList({
  areas,
  school,
}: {
  areas: SchoolAreas;
  school: { id: string; name: string };
}) {
  return (
    <SettingsRows
      areas={areas}
      contract={
        canSeeContract(areas) && (
          <ContractRow
            isFirst={groupSettings(areas).flat()[0] === "contract"}
            key="contract"
            schoolId={school.id}
          />
        )
      }
      town={
        areas.roles === "change" &&
        areas.settings !== "change" && (
          <Suspense fallback={null}>
            <TownRow schoolId={school.id} />
          </Suspense>
        )
      }
    />
  );
}
