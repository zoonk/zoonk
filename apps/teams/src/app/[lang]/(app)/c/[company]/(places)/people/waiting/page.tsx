import { ToPeople } from "@/components/app/to-people";
import { PLACE_PATHS } from "@/lib/places";

/** Each email about somebody who asked to join leads here, and whoever leads a team answers on Home. */
export default function WaitingPeoplePage({
  params,
}: PageProps<"/[lang]/c/[company]/people/waiting">) {
  return <ToPeople forLeads={PLACE_PATHS.home} forRuns={PLACE_PATHS.people} params={params} />;
}
