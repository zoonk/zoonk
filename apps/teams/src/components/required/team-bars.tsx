import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { type TeamCount } from "./list-people";

/** For more people than there's room for faces. Each bar opens the faces of one team. */
export function TeamBars({
  pathOf,
  teams,
}: {
  pathOf: (team: TeamCount) => string;
  teams: readonly TeamCount[];
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      {teams.map((team) => (
        <ListRowLink href={pathOf(team)} key={team.id}>
          <ListRowContent className="gap-2 py-3">
            <ListRowTitle>
              {team.name ??
                t({
                  description:
                    "In a list of a company's teams, last: the people who are in none of them.",
                  message: "In no team",
                })}
            </ListRowTitle>
            <Meter as="span">
              <MeterFill
                as="span"
                className="bg-success"
                share={team.all === 0 ? 0 : team.done / team.all}
              />
            </Meter>
          </ListRowContent>
          <ListRowTrailing className="self-end pb-1.5">
            {t({
              description: "How many people of a team have done something, beside its bar.",
              message: "{done, number} of {all, number}",
              values: { all: team.all, done: team.done },
            })}
          </ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
