"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { Button } from "@zoonk/ui/components/button";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { OPENS_PAGE_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { useExtracted } from "next-intl";
import { ANSWER_PATH, COMPANY_FIELD, QUERY_FIELD } from "./answer-form";

type Company = { id: string; logo: string | null; name: string };

function CompanyOption({ id, logo, name }: Company) {
  return (
    <RadioGroupOption className="hover:bg-muted has-data-checked:bg-muted picked:forced-fill flex cursor-pointer items-center gap-3 rounded-2xl border p-4 has-data-checked:border-transparent">
      <Avatar className="rounded-lg after:rounded-lg">
        <AvatarImage alt="" className="rounded-lg" src={logo ?? undefined} />
        <AvatarFallback className="rounded-lg">{name[0]}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">{name}</span>
      <RadioGroupItem value={id} />
    </RadioGroupOption>
  );
}

/** The browser posts it by itself, so it works before the page wakes up and may lead to an app. */
export function ConnectForm({
  companies,
  oauthQuery,
  tool,
}: {
  companies: Company[];
  oauthQuery: string;
  tool: string;
}) {
  const t = useExtracted();
  const [first, second] = companies;

  return (
    <form
      {...{ [OPENS_PAGE_ATTRIBUTE]: "" }}
      action={ANSWER_PATH}
      className="flex flex-col gap-7"
      method="post"
    >
      <input name={QUERY_FIELD} type="hidden" value={oauthQuery} />
      {second ? (
        <RadioGroup
          aria-label={t("Which company?")}
          className="gap-2"
          defaultValue={first?.id}
          name={COMPANY_FIELD}
        >
          {companies.map((company) => (
            <CompanyOption key={company.id} {...company} />
          ))}
        </RadioGroup>
      ) : (
        <input name={COMPANY_FIELD} type="hidden" value={first?.id} />
      )}
      <p className="text-sm text-balance">
        {t(
          "{tool} can read company data and suggest edits. Nothing changes without your approval.",
          { tool },
        )}
      </p>
      <div className="flex flex-col gap-2">
        <Button name="answer" size="lg" type="submit" value="connect">
          {t("Connect")}
        </Button>
        <Button name="answer" size="lg" type="submit" value="cancel" variant="ghost">
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}
