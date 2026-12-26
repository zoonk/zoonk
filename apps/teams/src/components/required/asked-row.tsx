import { getRequiredPath } from "@/lib/required-paths";
import { type readLawList } from "@zoonk/core/teams/required/law-list";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ScaleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

/** The way to every law we know of for this company, since the list above has only what somebody put there. */
export function AskedRow({
  company,
  laws,
}: {
  company: string;
  laws: z.output<typeof readLawList.output>["laws"];
}) {
  const t = useExtracted();

  const left = laws.filter(
    ({ isOrdered, isUnsure, trainingId }) => isOrdered && !isUnsure && !trainingId,
  ).length;

  return (
    <ListGroup>
      <ListRowLink href={getRequiredPath(company, "/check")}>
        <ListRowIcon>
          <ScaleIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description: "Title over the trainings laws ask of the company whose page this is.",
              message: "What the law asks of you",
            })}
          </ListRowTitle>
        </ListRowContent>
        {left > 0 && (
          <ListRowTrailing>
            {t({
              description:
                "Beside “What the law asks of you”: how many trainings a law asks for that the company hasn't put on its list.",
              message: "{count, number} not on your list",
              values: { count: left },
            })}
          </ListRowTrailing>
        )}
      </ListRowLink>
    </ListGroup>
  );
}
