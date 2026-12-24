"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { type seeWhatToShow } from "@zoonk/core/practice/asked-to-show";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSubtitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Picks = z.output<typeof seeWhatToShow.output>;

function RunRow({
  company,
  run: { endedAt, how, name, runId },
}: {
  company: string;
  run: Picks["runs"][number];
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const first = getFirstName(name);

  const ended = {
    agreed: t({
      description:
        "How a practice ended: the other person agreed. {name} is the invented person somebody practices with, such as Diane.",
      message: "{name} said yes",
      values: { name: first },
    }),
    fedUp: t({
      description:
        "How a practice ended: the other person had enough. {name} is the invented person somebody practices with, such as Diane.",
      message: "{name} left the chat",
      values: { name: first },
    }),
    outOfTime: t({
      description:
        "How a practice ended: the other person ran out of time. {name} is the invented person somebody practices with, such as Diane.",
      message: "{name} had to go",
      values: { name: first },
    }),
    personLeft: t({
      description: "How a practice ended: whoever practiced stopped it.",
      message: "You ended it",
    }),
  }[how];

  return (
    <ListRowLink href={getCompanyPath(company, `/practice/run/${runId}/show`)}>
      <ListRowLeading>
        <PersonAvatar person={{ name }} />
      </ListRowLeading>
      <ListRowContent className="py-2.5">
        <ListRowTitle>{ended}</ListRowTitle>
        <ListRowDescription>{formatDate(endedAt, "row")}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

/** Every practice of one thing, to pick the one somebody asked to see. The next page shows what goes. */
export function PickScreen({ company, runs, title, to }: Picks & { company: string }) {
  const t = useExtracted();
  const name = getFirstName(to);

  return (
    <TaskFrame exitHref={getCompanyPath(company, "")} headerTitle={title}>
      <header>
        <h1 className="text-title text-balance">
          {t({
            description:
              "Title over somebody's practices, to pick one. {name} is the colleague who sees it.",
            message: "Which one do you show {name}?",
            values: { name },
          })}
        </h1>
        <PageSubtitle>
          {t({
            description: "Under “Which one do you show {name}?”: nobody sees the other practices.",
            message: "The others stay yours alone",
          })}
        </PageSubtitle>
      </header>
      <ListGroup>
        {runs.map((run) => (
          <RunRow company={company} key={run.runId} run={run} />
        ))}
      </ListGroup>
    </TaskFrame>
  );
}
