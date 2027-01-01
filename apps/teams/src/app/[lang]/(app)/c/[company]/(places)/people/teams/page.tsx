import { ToPeople } from "@/components/app/to-people";
import { PLACE_PATHS } from "@/lib/places";

/** Teams are on People, over everybody. */
export default function TeamsPage({ params }: PageProps<"/[lang]/c/[company]/people/teams">) {
  return <ToPeople forLeads={PLACE_PATHS.team} forRuns="/people?teams=all" params={params} />;
}
