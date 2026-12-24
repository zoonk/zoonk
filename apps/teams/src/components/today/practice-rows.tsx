import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { getPracticePath } from "@/lib/learn-paths";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Today = z.output<typeof seeToday.output>;

function getShowPath(
  company: string,
  { runId, runs, situationId, workId }: Today["toShow"][number],
): string {
  if (runId) {
    return getCompanyPath(company, `/practice/run/${runId}/show`);
  }

  // With a colleague nothing was written down, so there's one to have first.
  return runs === 0
    ? getPracticePath({ company, situationId, workId })
    : getCompanyPath(company, `/practice/pick/${workId}`);
}

/** The practice somebody asked to see, and what comes back with somebody new. */
export function PracticeRows({
  comingBack,
  company,
  toShow,
}: Pick<Today, "comingBack" | "toShow"> & { company: string }) {
  const t = useExtracted();

  return (
    <>
      {toShow.map((asked) => (
        <ListRowLink href={getShowPath(company, asked)} key={asked.workId}>
          <ListRowIcon>
            <SendIcon />
          </ListRowIcon>
          <ListRowContent className="py-2.5">
            <ListRowTitle>
              {t({
                description:
                  "A row on somebody's Today. {name} asked them to show one practice, which they pick.",
                message: "Pick a practice to show {name}",
                values: { name: getFirstName(asked.to) },
              })}
            </ListRowTitle>
            <ListRowDescription>{asked.title}</ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      ))}
      {comingBack.map(({ situationId, title }) => (
        <ListRowLink href={getPracticePath({ company, situationId })} key={situationId}>
          <ListRowIcon>
            <MessagesSquareIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{title}</ListRowTitle>
            <ListRowDescription>
              {t({
                description:
                  "Under a conversation somebody practiced days ago. Another made-up person has the same problem.",
                message: "Someone new writes about this",
              })}
            </ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      ))}
    </>
  );
}
