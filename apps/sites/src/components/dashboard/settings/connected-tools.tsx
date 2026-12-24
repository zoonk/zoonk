import { getViewerDay } from "@/lib/viewer-day";
import { type BrandConnection } from "@zoonk/core/brands/connections/list-connections";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getLearnerClock } from "@zoonk/learner-web/lib/learner/learner-clock";
import { AIToolIcon } from "@zoonk/ui/components/ai-tool-icon";
import { getExtracted } from "next-intl/server";
import { DisconnectTool } from "./disconnect-tool";
import { getConnectionKind } from "./tool-kinds";

/** The tools that can reach the company now: which, whose, and since when they've been quiet. */
export async function ConnectedTools({ connections }: { connections: BrandConnection[] }) {
  const [t, day, { now }] = await Promise.all([getExtracted(), getViewerDay(), getLearnerClock()]);

  const today = day(new Date(now), { dateStyle: "short" });

  const toLastUse = (date: Date) =>
    day(date, { dateStyle: "short" }) === today
      ? t("Last used today")
      : t("Last used {date}", { date: day(date, { day: "numeric", month: "short" }) });

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over the AI tools a company already uses.",
          message: "Connected",
        })}
      </PageSectionTitle>
      <ListGroup>
        {connections.map(({ address, canEnd, clientId, kind, lastUsedAt, name, person }) => (
          <ListRow className="items-center" key={`${clientId} ${person.id}`}>
            <ListRowLeading>
              <AIToolIcon className="size-5" kind={getConnectionKind({ address, kind })} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">
                {kind === "cli" ? t("Command line") : name}
              </ListRowTitle>
              <ListRowDescription className="wrap-anywhere">
                {[
                  // Only a tool we don't know needs its site beside a name it gave itself.
                  !getConnectionKind({ address, kind }) && address,
                  person.name,
                  toLastUse(lastUsedAt),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </ListRowDescription>
            </ListRowContent>
            {canEnd && <DisconnectTool clientId={clientId} name={name} userId={person.id} />}
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
