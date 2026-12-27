import { getOwnTownPath } from "@/lib/town-paths";
import { getSeenTown } from "@zoonk/core/schools/town/get-town";
import { ListRowIconLink } from "@zoonk/learn/_components/list-group";
import { LandmarkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The town a school is in or was asked by. Most schools have none, and no row. */
export async function TownRow({ schoolId }: { schoolId: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getSeenTown(schoolId)]);
  const seen = answer.status === "ready" ? answer.data : null;
  const [ask] = seen?.asks ?? [];
  const name = seen?.town?.name ?? ask?.townName;

  return (
    name && (
      <ListRowIconLink
        href={getOwnTownPath()}
        icon={<LandmarkIcon />}
        title={t({ description: "The town or the group a school is in.", message: "Town" })}
        value={<span className="font-sans">{name}</span>}
      />
    )
  );
}
