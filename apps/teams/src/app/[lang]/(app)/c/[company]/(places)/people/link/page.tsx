import { ToPeople } from "@/components/app/to-people";
import { PLACE_PATHS } from "@/lib/places";

/** A link is made where people are brought in, and on a team's own page for that team. */
export default function LinkPage({ params }: PageProps<"/[lang]/c/[company]/people/link">) {
  return <ToPeople forLeads={PLACE_PATHS.team} forRuns="/people/add" params={params} />;
}
