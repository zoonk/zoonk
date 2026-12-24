"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { DramaIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startColleagueAction } from "./practice-actions";
import { usePracticeAction } from "./use-practice-action";

/** Two people, a phone each: one is the other person, and one answers. */
export function PickSide({
  exitHref,
  isBusy = false,
  onPick,
  person,
  title,
}: {
  exitHref: string;
  isBusy?: boolean;
  onPick: (side: "answer" | "play") => void;
  person: { name: string; relation: string };
  title: string;
}) {
  const t = useExtracted();

  return (
    <TaskFrame exitHref={exitHref} headerTitle={title}>
      <h1 className="text-title text-balance">
        {t({
          description:
            "Title when two colleagues practice together: each one picks which side they play, themselves or the invented person.",
          message: "Who do you play?",
        })}
      </h1>
      <ListGroup>
        <ListRowButton disabled={isBusy} onClick={() => onPick("answer")}>
          <ListRowIcon>
            <UserRoundIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "A choice under “Who do you play?”: they answer as themselves, and a colleague plays the other person.",
                message: "Yourself",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
        <ListRowButton disabled={isBusy} onClick={() => onPick("play")}>
          <ListRowIcon>
            <DramaIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "A choice under “Who do you play?”: the invented person and who they are, as in “Diane, a customer”.",
                message: "{name}, {relation}",
                values: { name: getFirstName(person.name), relation: person.relation },
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
    </TaskFrame>
  );
}

export function ColleagueChoice({
  company,
  person,
  situationId,
  title,
  workId,
}: {
  company: string;
  person: { name: string; relation: string };
  situationId: string;
  title: string;
  workId: string | null;
}) {
  const start = usePracticeAction();

  return (
    <PickSide
      exitHref={getCompanyPath(company, `/practice/${situationId}`)}
      isBusy={start.isBusy}
      onPick={(side) =>
        start.run(() => startColleagueAction({ company, isHard: false, side, situationId, workId }))
      }
      person={person}
      title={title}
    />
  );
}
