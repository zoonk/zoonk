"use client";

import { CompanyName } from "@/components/steps/company-name";
import { DropList, PasteList, PickList } from "@/components/steps/drop-list";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { readListAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The easiest way from a phone, so it's first there. On a laptop the list is at hand. */
function LinkRow({ address, className }: { address: string; className: string }) {
  const t = useExtracted();

  return (
    <ListGroup className={className}>
      <ListRowLink href={getCompanyPath(address, "/people/link")}>
        <ListRowIcon>
          <LinkIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Send a link to your group chat")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}

export function BringPeople({ company, isNew }: { company: MyCompany; isNew: boolean }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const { address } = company;

  const send = (form: FormData) =>
    change(() => readListAction(address, form), {
      onReady: ({ id: listId }) => router.push(getCompanyPath(address, `/people/add/${listId}`)),
      refusals: {
        nobodyFound: t(
          "We couldn’t find anybody there. Try a list with a name and an email on each line.",
        ),
        notOpened: t(
          "We couldn’t open that file. Save it again as an Excel file, or paste your list.",
        ),
        tooBig: t("That file is over 4 MB. Leave only the list of people in it."),
        tooLong: t({
          description:
            "Somebody sent a list we'd only read in part, so we read none of it. A line is a person, and columns are what stands beside each one.",
          message:
            "That’s over 6,000 lines or 400 columns. Leave only the list in it, or split it into smaller files.",
        }),
      },
    });

  return (
    <StepPage
      end={{
        href: isNew ? getCompanyPath(address) : getCompanyPath(address, "/people"),
        label: isNew
          ? t({
              description: "[button] Skips bringing people to a new company for now.",
              message: "Later",
            })
          : t("Cancel"),
      }}
      mark={<CompanyName {...company} />}
      title={t("Bring your people")}
    >
      <LinkRow address={address} className="lg:hidden" />
      <DropList onSend={send} reading={pending} />
      <PasteList
        label={t("Or paste their names and emails")}
        onSend={send}
        pending={pending}
        placeholder={t({
          description:
            "The empty field's example of a list of people, one on each line: a name, an email and a team. Use names and an address people write in this language, and keep the two lines.",
          message: "Nina Park, nina@company.com, Sales\nLeo Martins, leo@company.com",
        })}
      />
      <LinkRow address={address} className="max-lg:hidden" />
      <PickList onSend={send} reading={pending} />
    </StepPage>
  );
}
