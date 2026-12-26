import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";

const NAMED = 12;

function LeftOutRow({
  children,
  end,
  names,
}: {
  children: string;
  end?: React.ReactNode;
  names: readonly string[];
}) {
  const t = useExtracted();
  const format = useFormatter();
  const more = names.length - NAMED;

  const listed = [
    ...names.slice(0, NAMED),
    ...(more > 0
      ? [
          t({
            description: "[more-people] Ends a list of names that goes on.",
            id: "morePeople",
            message: "{count, number} more",
            values: { count: more },
          }),
        ]
      : []),
  ];

  return (
    names.length > 0 && (
      <ListRow>
        <ListRowContent>
          <ListRowTitle>{format.list(listed)}</ListRowTitle>
          <ListRowDescription>{children}</ListRowDescription>
          {end && <span className="pt-2">{end}</span>}
        </ListRowContent>
      </ListRow>
    )
  );
}

/** Who was left out, by name, and why, so nobody thinks a line was lost. */
export function LeftOut({
  children,
  strangers,
  unread,
  withoutDay,
}: Pick<z.output<typeof readPastTraining.output>, "strangers" | "unread" | "withoutDay"> & {
  /** What can be done about whoever isn't in the company. */
  children?: React.ReactNode;
}) {
  const t = useExtracted();

  const undated = withoutDay.map(({ name, training, written }) =>
    [name, training, written].filter(Boolean).join(" · "),
  );

  return (
    strangers.length + unread.length + withoutDay.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Over the names on a list of past training that weren't used.",
            message: "Not used yet",
          })}
        </PageSectionTitle>
        <ListGroup>
          <LeftOutRow end={children} names={strangers}>
            {t({
              description:
                "Under names on a list of past training that nobody on the company's own list has.",
              message: "Not in your company here",
            })}
          </LeftOutRow>
          <LeftOutRow names={[...new Set(undated)]}>
            {t({
              description:
                "Under names on a list of past training whose lines have no date, or one in the future.",
              message: "No date, or one that hasn’t come yet",
            })}
          </LeftOutRow>
          <LeftOutRow names={unread}>
            {t({
              description:
                "Under the names of columns and sheets of a spreadsheet of past training that held no dates, such as “Notes”.",
              message: "Columns and sheets with no dates",
            })}
          </LeftOutRow>
        </ListGroup>
      </PageSection>
    )
  );
}
