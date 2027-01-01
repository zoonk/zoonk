import { getMyPlace } from "@/lib/my-company";
import { getPaths } from "@/lib/my-paths";
import { getGoing, getProposals, getTrainings } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { type OnShelf, listShelf } from "./list-shelf";

/** Each part is for whoever may see it, and the shelf holds what this person gets. */
function orElse<Data, Other>(answer: TeamsAnswer<Data>, other: Other): Data | Other {
  return answer.status === "ready" ? answer.data : other;
}

/** The company's own. Its tabs ask too, since there's none for it before its first course. */
export async function readShelf({
  company,
  params,
}: {
  company: string;
  params: Promise<{ company: string }>;
}): Promise<{ items: OnShelf[]; today: Date | null }> {
  const { leads, role } = await getMyPlace({ params, place: "courses" });
  const writes = role !== "learns";
  const leadsSome = leadsPeople({ leads, role });

  const [trainings, going, proposals, paths] = await Promise.all([
    writes ? getTrainings(company).then(readyOrMissing) : null,
    getGoing(company).then((answer) => orElse(answer, null)),
    getProposals(company).then((answer) => orElse(answer, [])),
    writes && !leadsSome ? getPaths(company).then((answer) => orElse(answer, [])) : [],
  ]);

  return { items: listShelf({ going, paths, proposals, trainings }), today: going?.today ?? null };
}
