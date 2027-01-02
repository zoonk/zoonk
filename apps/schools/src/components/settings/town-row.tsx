import { getSeenTown } from "@zoonk/core/schools/town/get-town";
import {
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { LandmarkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { SettingLink } from "./setting-link";

/** The town a school is in or was asked by. Most schools have none, and no row. */
export async function TownRow({ schoolId }: { schoolId: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getSeenTown(schoolId)]);
  const seen = answer.status === "ready" ? answer.data : null;
  const [ask] = seen?.asks ?? [];
  const name = seen?.town?.name ?? ask?.townName;

  return (
    name && (
      <SettingLink setting="town">
        <ListRowIcon>
          <LandmarkIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({ description: "The town or the group a school is in.", message: "Town" })}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="font-sans">{name}</ListRowTrailing>
      </SettingLink>
    )
  );
}
