"use client";

import { AuthBar } from "@/components/auth-bar";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { DecisionHeading } from "@zoonk/ui/components/decision-heading";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { QuietAction } from "@zoonk/ui/components/quiet-action";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { OPENS_PAGE_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { useExtracted } from "next-intl";
import { ANSWER_PATH, COMPANY_FIELD, QUERY_FIELD } from "./answer-form";

type Company = {
  color: string | null;
  id: string;
  logo: string | null;
  name: string;
  product: "brands" | "teams";
};

function CompanyOption({ color, id, logo, name, product }: Company) {
  const t = useExtracted();

  return (
    <RadioGroupOption className="hover:bg-muted has-data-checked:bg-muted picked:forced-fill flex cursor-pointer items-center gap-3 rounded-2xl border p-4 has-data-checked:border-transparent">
      <CompanyMark className="size-8" color={color} logo={logo} name={name} />
      <span className="flex min-w-0 flex-1 flex-col text-sm wrap-anywhere">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground">
          {product === "teams"
            ? t({
                description:
                  "Under a company's name: what of it an AI tool will work for, its own people's courses.",
                message: "Your team",
              })
            : t({
                description:
                  "Under a company's name: what of it an AI tool will work for, the page its customers see.",
                message: "Your public page",
              })}
        </span>
      </span>
      <RadioGroupItem value={id} />
    </RadioGroupOption>
  );
}

/**
 * The browser posts it by itself, so it works before the page wakes up and may lead to an app.
 * `mark` says who's asking and `title` for what.
 */
export function ConnectForm({
  companies,
  mark,
  oauthQuery,
  title,
  tool,
}: {
  companies: Company[];
  mark: React.ReactNode;
  oauthQuery: string;
  title: string;
  tool: string;
}) {
  const t = useExtracted();
  const [first, second] = companies;
  const hasPage = companies.some(({ product }) => product === "brands");
  const hasTeam = companies.some(({ product }) => product === "teams");

  const access = (
    <>
      {hasPage && (
        <p className="text-sm text-balance">
          {t(
            "{tool} can read your page, your courses and what customers ask, with the names and emails they share with you. It can suggest edits, and nothing changes until your team approves.",
            { tool },
          )}
        </p>
      )}
      {hasTeam && (
        <p className="text-sm text-balance">
          {t({
            description:
              "What an AI tool can do for a company that trains its people. {tool} is the tool, such as Claude.",
            message:
              "For your team, {tool} can read your courses, your documents and how each course goes, with nobody’s name unless an owner allows it. It can suggest courses, and nobody gets one until a person approves.",
            values: { tool },
          })}
        </p>
      )}
    </>
  );

  return (
    <form
      {...{ [OPENS_PAGE_ATTRIBUTE]: "" }}
      action={ANSWER_PATH}
      className="contents"
      method="post"
    >
      <div className="my-auto flex w-full max-w-sm flex-col gap-7 pb-10">
        <DecisionHeading mark={mark} title={title}>
          {!second && access}
        </DecisionHeading>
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
        {second && access}
      </div>
      <AuthBar>
        <QuietAction name="answer" type="submit" value="cancel">
          {t("Cancel")}
        </QuietAction>
        <EnterButton enter="off" name="answer" size="xl" type="submit" value="connect">
          {t("Connect")}
        </EnterButton>
      </AuthBar>
    </form>
  );
}
