import { type seeFamiliesWaiting } from "@zoonk/core/schools/today/see-families-waiting";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { MailIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type z } from "zod";

type Waiting = Pick<z.output<typeof seeFamiliesWaiting.output>, "today" | "waiting">;

/** Whose family wrote and to whom, never what: only the person they wrote to opens it. */
export async function FamiliesWaiting({ today, waiting }: Waiting) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Messages from families that nobody at school opened since yesterday.",
          message: "Nobody opened their message",
        })}
      </PageSectionTitle>
      <ListGroup>
        {waiting.map(({ children, id, isMine, since, to }) => {
          const row = (
            <>
              <ListRowIcon>
                <MailIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{children.join(", ")}</ListRowTitle>
                <ListRowDescription>
                  {isMine
                    ? t({
                        description: "Whom a family's message is for: the person reading this.",
                        message: "To you",
                      })
                    : t({
                        description: "Whom a family's message is for, a teacher by name.",
                        message: "To {name}",
                        values: { name: to },
                      })}
                </ListRowDescription>
              </ListRowContent>
              <ListRowTrailing>{formatIsoDate({ isoDate: since, locale, today })}</ListRowTrailing>
            </>
          );

          return isMine ? (
            <ListRowLink href={`/messages/${id}`} key={id}>
              {row}
            </ListRowLink>
          ) : (
            <ListRow key={id}>{row}</ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}
