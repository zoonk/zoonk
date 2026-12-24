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
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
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

/** A spreadsheet, a payroll file or names pasted from anywhere. None of it is needed to start. */
export function BringPeople({
  company,
  isNew,
}: {
  company: MyCompany;
  /** Right after opening the company, so it can wait. */
  isNew: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const { address } = company;

  const send = (form: FormData) =>
    change(() => readListAction(address, form), {
      onReady: ({ id: listId }) => router.push(getCompanyPath(address, `/people/add/${listId}`)),
      refusals: {
        nobodyFound: t("We couldn’t find any names there. Try a list with a name on each line."),
        tooBig: t("That file is over 4 MB. Leave only the list of people in it."),
      },
    });

  return (
    <StepPage
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={isNew ? getCompanyPath(address) : getCompanyPath(address, "/people")}
        >
          {isNew
            ? t({
                description: "Skips bringing people to a new company for now.",
                message: "Later",
              })
            : t("Cancel")}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={t("Bring your people")}
    >
      <LinkRow address={address} className="lg:hidden" />
      <DropList onSend={send} reading={pending} />
      <PasteList
        label={t("Or paste their names")}
        onSend={send}
        pending={pending}
        placeholder={"Nina Park, nina@company.com\nLeo Martins, leo@company.com"}
      />
      <LinkRow address={address} className="max-lg:hidden" />
      <PickList onSend={send} reading={pending} />
    </StepPage>
  );
}
