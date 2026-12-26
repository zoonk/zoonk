import { useStillHas } from "@/components/results/use-still-has";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { getMyTeam, getWritten } from "@/lib/team-reads";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { UsersIcon } from "lucide-react";

type Waiting = { people: { id: string; name: string }[]; title: string };

/**
 * Whoever has the nearest thing of a team past its day, or on it, until they were written to. Whoever runs the
 * company has these under "Waiting for you".
 */
export async function readTeamStillHas(params: Promise<{ company: string }>) {
  const mine = await getMyCompany(params);

  if (!mine?.leads || runsCompany(mine)) {
    return null;
  }

  const company = mine.address;
  const team = await getMyTeam(company);
  const now = team.status === "ready" ? team.data.now : null;

  if (team.status !== "ready" || !now) {
    return null;
  }

  const { today } = team.data;
  const reached = now.people.filter(({ dueOn }) => dueOn !== null && dueOn <= today);

  if (reached.length === 0) {
    return null;
  }

  const written = await getWritten({ company, id: now.id, kind: now.kind });

  const sent = new Set(
    (written.status === "ready" ? written.data : [])
      .filter(({ isSent }) => isSent)
      .map(({ personId }) => personId),
  );

  const people = reached.filter(({ id }) => !sent.has(id));
  return people.length > 0 ? { company, people, title: now.title } : null;
}

function Row({ company, people, title }: Waiting & { company: string }) {
  const stillHas = useStillHas();
  const [first, second] = people;

  return (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/team")}>
        {first && !second ? (
          <ListRowLeading>
            <PersonAvatar person={{ name: first.name }} />
          </ListRowLeading>
        ) : (
          <ListRowIcon>
            <UsersIcon aria-hidden="true" />
          </ListRowIcon>
        )}
        <ListRowContent>
          <ListRowTitle>{stillHas({ people, title })}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}

export async function TeamStillHas({ params }: { params: Promise<{ company: string }> }) {
  const waiting = await readTeamStillHas(params);
  return waiting && <Row {...waiting} />;
}
