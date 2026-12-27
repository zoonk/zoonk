"use client";

import { getRoundPath } from "@/lib/rounds/round-paths";
import { type RunningRounds as Running } from "@zoonk/core/schools/rounds/see-rounds";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ClipboardListIcon } from "lucide-react";
import { useTestDays } from "../tests/use-test-days";

/** Tests classes are taking now, each to see how far they are. */
export function RunningRounds({ rounds: { running, today } }: { rounds: Running }) {
  const showDays = useTestDays();

  return (
    running.length > 0 && (
      <ListGroup>
        {running.map(({ firstDay, id, lastDay, title }) => (
          <ListRowLink href={getRoundPath(id)} key={id}>
            <ListRowIcon>
              <ClipboardListIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">
              {showDays({ day: lastDay, opensOn: firstDay, today })}
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    )
  );
}
