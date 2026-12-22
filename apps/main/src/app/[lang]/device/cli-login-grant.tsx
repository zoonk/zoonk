"use client";

import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetRow } from "@zoonk/learn/_components/sheet-row";
import { CheckIcon, ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";

function StaysLoggedIn() {
  const t = useExtracted("deviceLogin");

  return (
    <ListRow>
      <ListRowLeading>
        <ClockIcon aria-hidden="true" />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "A row on the CLI login page: the CLI stays logged in on that computer until it goes unused for the time at the row's end.",
              message: "Stays logged in",
            })}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          {t({
            description:
              "At the end of the Stays logged in row on the CLI login page: the login ends after this long without use.",
            message: "{count, plural, one {# day unused} other {# days unused}}",
            values: { count: 30 },
          })}
        </ListRowTrailing>
      </ListRowBody>
      <ListRowChevronSpace />
    </ListRow>
  );
}

/** What our command line gets for someone's companies: what their AI tools get. */
export function CompaniesGrant() {
  const t = useExtracted("deviceLogin");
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
              "A row on the CLI login page for companies: the CLI may read what the person's companies have on Zoonk. Shown with a check mark.",
            message: "Read your companies’ data",
          })}
          trailing={t({
            description:
              "At the end of the Read your companies' data row on the CLI login page: the CLI reads it as the person approving.",
            message: "as you",
          })}
        >
          <p className="text-muted-foreground">
            {t(
              "The page, courses and numbers of every company you’re in, and the names and emails of people who agreed to share them.",
            )}
          </p>
        </SheetRow>

        <SheetRow
          icon={allowed}
          title={t({
            description:
              "A row on the CLI login page for companies: the CLI may suggest edits to what the companies have on Zoonk. Shown with a check mark.",
            message: "Suggest edits",
          })}
          trailing={t({
            description:
              "At the end of the Suggest edits row on the CLI login page: nothing changes until someone on the company's team approves it.",
            message: "your team approves",
          })}
        >
          <p className="text-muted-foreground">
            {t("Nothing changes until an admin approves it with a passkey.")}
          </p>
        </SheetRow>

        <StaysLoggedIn />
      </ListGroup>
    </section>
  );
}

export function StaffGrant({ email }: { email: string }) {
  const t = useExtracted("deviceLogin");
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
              "At the end of the Repair plans row on the CLI login page: the CLI runs only the repairs that Zoonk's releases add.",
            message: "after a release",
          })}
        >
          <p className="text-muted-foreground">
            {t(
              "It can run the repairs a release adds to learners’ plans and progress. Each repair is logged as yours.",
            )}
          </p>
        </SheetRow>

        <StaysLoggedIn />
      </ListGroup>
    </section>
  );
}
