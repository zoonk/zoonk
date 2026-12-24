"use client";

import { useChange } from "@/components/use-change";
import { makeLinkAction, stopLinkAction } from "@/lib/actions/company-actions";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { CopyIcon, LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

type JoinLink = {
  endsAt: Date;
  group: string | null;
  id: string;
  joined: number;
  madeBy: string | null;
};

function StopLink({ company, id }: { company: string; id: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      className="self-center"
      onClick={() => change(() => stopLinkAction(company, id))}
      variant="outline"
    >
      {t({ description: "Ends a link before its day.", message: "Stop it" })}
    </Button>
  );
}

/** Room for a big group chat: somebody says yes to each name anyway. */
const MOST_PEOPLE = 200;

/** Throws what couldn't be made, so nothing is copied in its place. */
async function makeUrl(company: string): Promise<string> {
  const made = await makeLinkAction(company, { maxPeople: MOST_PEOPLE });

  if (made.status !== "ready") {
    throw new Error(made.status);
  }

  return new URL(made.data.path, globalThis.location.origin).href;
}

/**
 * Makes a link and copies it, in one press. A link can't be copied again later, since only its mark is kept. The
 * copy starts with the press and waits for the link, or Safari takes it for one that nobody asked for.
 */
function CopyNewLink({ company }: { company: string }) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  const copy = () =>
    startTransition(async () => {
      const { error } = await safeAsync(() =>
        navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": makeUrl(company).then((url) => new Blob([url], { type: "text/plain" })),
          }),
        ]),
      );

      if (error) {
        showErrorToast(t("Something went wrong. Try again."));
      } else {
        showSuccessToast(t("Copied"));
      }
    });

  return (
    <Button
      busy={pending}
      className="self-start"
      icon={<CopyIcon aria-hidden="true" />}
      onClick={copy}
      size="lg"
    >
      {t({
        description: "A button. Makes a link that brings people into a company, and copies it.",
        message: "Copy a new link",
      })}
    </Button>
  );
}

/** A link to send people, then the ones that still work, each with how many it brought. */
export function JoinLinks({ company, links }: { company: string; links: JoinLink[] }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  return (
    <PageSection>
      <PageSectionTitle>{t("Links to join")}</PageSectionTitle>
      <CopyNewLink company={company} />
      {links.length > 0 && (
        <ListGroup>
          {links.map(({ endsAt, group, id, joined, madeBy }) => (
            <ListRow key={id}>
              <ListRowIcon>
                <LinkIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description: "How many people came in with a link.",
                    message:
                      "{count, plural, =0 {Nobody joined yet} one {# person joined} other {# people joined}}",
                    values: { count: joined },
                  })}
                </ListRowTitle>
                <ListRowDescription>
                  {[group, madeBy, t("until {day}", { day: formatDate(endsAt) })]
                    .filter(Boolean)
                    .join(", ")}
                </ListRowDescription>
              </ListRowContent>
              <StopLink company={company} id={id} />
            </ListRow>
          ))}
        </ListGroup>
      )}
    </PageSection>
  );
}
