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
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { QuietLine } from "./practice-parts";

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
    agreed: t("{name} said yes", { name: first }),
    fedUp: t("{name} left the chat", { name: first }),
    outOfTime: t("{name} had to go", { name: first }),
    personLeft: t("You ended it"),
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
      <h1 className="text-title text-balance">{t("Which one do you show {name}?", { name })}</h1>
      <QuietLine icon={<LockIcon aria-hidden="true" />}>
        {t("The others stay yours alone")}
      </QuietLine>
      <ListGroup>
        {runs.map((run) => (
          <RunRow company={company} key={run.runId} run={run} />
        ))}
      </ListGroup>
    </TaskFrame>
  );
}
