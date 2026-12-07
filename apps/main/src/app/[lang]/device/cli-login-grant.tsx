"use client";

import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetRow } from "@zoonk/learn/_components/sheet-row";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, ClockIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";

function GrantRowParts({
  icon,
  muted = false,
  title,
  trailing,
}: {
  icon: React.ReactNode;
  muted?: boolean;
  title: string;
  trailing?: string;
}) {
  return (
    <>
      <ListRowLeading className={cn(muted && "text-muted-foreground")}>{icon}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(muted && "text-muted-foreground")}>{title}</ListRowTitle>
        </ListRowContent>
        {trailing && <ListRowTrailing>{trailing}</ListRowTrailing>}
      </ListRowBody>
    </>
  );
}

/** What the CLI may do, marked: three things it can (each opens its detail), one it can't, how long it stays. */
export function Grant({ email }: { email: string }) {
  const t = useExtracted();
  const id = useId();
  const allowed = <CheckIcon aria-hidden="true" />;

  return (
    <section aria-labelledby={id}>
      <h2 className="sr-only" id={id}>
        {t("If you approve")}
      </h2>

      <ListGroup>
        <SheetRow
          icon={allowed}
          title={t({
            description:
              "A row on the CLI login page: what the CLI may do once approved. Shown with a check mark.",
            message: "Read production data",
          })}
          trailing={t({
            description:
              "At the end of the Read production data row on the CLI login page: the CLI reads it as the person approving.",
            message: "as you",
          })}
        >
          <p className="text-muted-foreground">
            {t("The CLI reads production data as {email}, such as accounts, plans and answers.", {
              email,
            })}
          </p>
        </SheetRow>

        <SheetRow
          icon={allowed}
          title={t({
            description:
              "A row on the CLI login page: what the CLI may do once approved. Shown with a check mark.",
            message: "Propose content fixes",
          })}
          trailing={t({
            description:
              "At the end of the Propose content fixes row on the CLI login page: each fix waits for a person's approval.",
            message: "you approve",
          })}
        >
          <p className="text-muted-foreground">
            {t(
              "It can propose fixes to course content. Each one waits until a person approves it in Admin with a passkey.",
            )}
          </p>
        </SheetRow>

        <SheetRow
          icon={allowed}
          title={t({
            description:
              "A row on the CLI login page: what the CLI may do once approved. Shown with a check mark.",
            message: "Repair plans",
          })}
          trailing={t({
            description:
              "At the end of the Repair plans row on the CLI login page: the CLI repairs a plan only to carry a new release's fix to plans made before it.",
            message: "after a release",
          })}
        >
          <p className="text-muted-foreground">
            {t(
              "When a release fixes how plans are made, the CLI can bring that fix to plans made earlier. Finished lessons stay, and each repair is logged.",
            )}
          </p>
        </SheetRow>

        <ListRow>
          <GrantRowParts
            icon={<XIcon aria-hidden="true" />}
            muted
            title={t("It can't change course content by itself.")}
          />
        </ListRow>

        <ListRow>
          <GrantRowParts
            icon={<ClockIcon aria-hidden="true" />}
            title={t({
              description:
                "A row on the CLI login page: the CLI stays logged in on that computer until it goes unused for the time at the row's end.",
              message: "Stays logged in",
            })}
            trailing={t({
              description:
                "At the end of the Stays logged in row on the CLI login page: the login ends after this long without use.",
              message: "{count, plural, one {# day unused} other {# days unused}}",
              values: { count: 30 },
            })}
          />
        </ListRow>
      </ListGroup>
    </section>
  );
}
