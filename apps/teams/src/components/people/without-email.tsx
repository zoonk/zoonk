"use client";

import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { BanknoteIcon, LinkIcon, type LucideIcon, PresentationIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { NAMED, useNames } from "./list-notes";

function Line({ children, icon: Icon }: { children: React.ReactNode; icon: LucideIcon }) {
  return (
    <li className="flex items-start gap-3">
      <Icon aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </li>
  );
}

/** Read before anybody is added or paid for: how whoever has no email gets in, and what's left without a way. */
export function WithoutEmail({
  mistyped,
  people,
}: {
  /** They have an email, and a line of their own says what's wrong with it. */
  mistyped: readonly { name: string }[];
  people: readonly { email: string | null; name: string }[];
}) {
  const t = useExtracted();
  const format = useFormatter();
  const toNames = useNames();

  const names = people.flatMap(({ email, name }) =>
    email || mistyped.some((slip) => slip.name === name) ? [] : [name],
  );

  if (names.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over the people of a list who have no email on it.",
          message: "{count, plural, one {# has no email} other {# have no email}}",
          values: { count: names.length },
        })}
      </PageSectionTitle>
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-muted-foreground">{toNames(names)}</p>
        {names.length > NAMED + 1 && (
          <QuietDisclosure
            label={t({
              description: "Opens every name of the people of a list who have no email.",
              message: "Everyone without an email",
            })}
          >
            <p className="pt-2">{format.list(names)}</p>
          </QuietDisclosure>
        )}
        <ul className="flex flex-col gap-3">
          <Line icon={LinkIcon}>
            {t({
              description: "How people of a company's list who have no email on it get in.",
              message:
                "You send them a link, and they log in with Google, Apple or any email of their own.",
            })}
          </Line>
          <Line icon={PresentationIcon}>
            {t({
              description:
                "After how people log in. Of whoever has no Google or Apple account and no email at all.",
              message:
                "With none of those they can’t take lessons here. You can still record what they’re taught in person.",
            })}
          </Line>
          <Line icon={BanknoteIcon}>
            {t({
              description: "Of people with no email, before a company adds them to its bill.",
              message: "They count in the price like everyone else.",
            })}
          </Line>
        </ul>
      </div>
    </PageSection>
  );
}
