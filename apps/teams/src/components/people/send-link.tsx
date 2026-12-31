"use client";

import { countOnPlan } from "@/components/billing/count-on-plan";
import { useAddedPrice, useTeamPrice } from "@/components/billing/use-price";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { makeLinkAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { runsCompany } from "@/lib/places";
import { LINK_PEOPLE_PATH } from "@/lib/send-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type MadeLink, MessageReady } from "./message-ready";
import { TeamField } from "./team-field";

const USUAL = "10";
const DIGITS = /\D/gu;

function LinkReady({
  company,
  made,
  teamPrice,
}: {
  company: MyCompany;
  made: MadeLink;
  /** Null once there's a plan. */
  teamPrice: string | null;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  const words = t("Join our training at {company}: {url}", {
    company: company.name,
    url: made.url,
  });

  return (
    <MessageReady
      // Whoever leads a team has no page of people, and Today says who asked.
      backTo={runsCompany(company) ? LINK_PEOPLE_PATH : undefined}
      company={company}
      send={t("Send it")}
      title={t("Your link is ready")}
      words={words}
    >
      <p className="bg-muted rounded-xl p-5 leading-7 wrap-anywhere select-all">{words}</p>
      <div className="text-muted-foreground flex flex-col gap-2 text-sm">
        <p>
          {teamPrice
            ? t("It works until {day}. People get in once you say yes and your plan starts.", {
                day: formatDate(made.endsAt, "sentence"),
              })
            : t("It works until {day}. Nobody gets in before you say yes.", {
                day: formatDate(made.endsAt, "sentence"),
              })}
        </p>
        {teamPrice && <p>{teamPrice}</p>}
      </div>
    </MessageReady>
  );
}

export function SendLink({
  children,
  company,
  groups,
  listed,
  offer,
}: {
  /** Under what makes one: the links there are. */
  children?: React.ReactNode;
  company: MyCompany;
  groups: readonly { id: string; name: string }[];
  /** On the list with no email, so the link is for them first, and the price has them already. */
  listed: number;
  /** For whoever runs it, who answers for the bill. */
  offer: Offer | null;
}) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange();
  const runs = runsCompany(company);
  const [people, setPeople] = useState(listed > 0 ? String(listed) : USUAL);
  const [groupId, setGroupId] = useState(runs ? "" : (groups[0]?.id ?? ""));
  const [made, setMade] = useState<MadeLink | null>(null);
  const added = Math.max(0, Number(people) - listed);
  const price = useAddedPrice(offer, added);
  const everybody = offer ? countOnPlan(offer, added) : 0;
  const wholePrice = useTeamPrice(offer, everybody);
  const teamPrice = offer?.isPaying ? null : wholePrice;

  if (made) {
    return <LinkReady company={company} made={made} teamPrice={teamPrice} />;
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        change(
          () =>
            makeLinkAction(company.address, {
              maxPeople: Number(people),
              ...(groupId && { groupId }),
            }),
          {
            onReady: ({ endsAt, path }) =>
              setMade({ endsAt, url: new URL(path, globalThis.location.origin).href }),
          },
        );
      }}
    >
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={pending} disabled={Number(people) < 1} type="submit">
                {t("Make the link")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        end={{
          href: getCompanyPath(company.address, runs ? "/people/add" : ""),
          label: t("Cancel"),
        }}
        mark={<CompanyName {...company} />}
        title={t("A link for your group chat")}
      >
        <Field>
          <FieldLabel htmlFor={id}>{t("How many people will join?")}</FieldLabel>
          <div className="flex items-center gap-4">
            <Input
              className="max-w-32"
              id={id}
              inputMode="numeric"
              maxLength={4}
              onChange={(event) => setPeople(event.target.value.replaceAll(DIGITS, ""))}
              value={people}
            />
            <span aria-live="polite" className="text-muted-foreground text-sm">
              {price &&
                t({
                  description:
                    "Over the button that adds people to a company. {price} is what they add to its bill.",
                  message: "{price} more a month",
                  values: { price },
                })}
              {offer?.isPaying &&
                added === 0 &&
                Number(people) > 0 &&
                t({
                  description:
                    "Beside how many people will join by a link, when the company has that many on its list with no email and pays for them.",
                  message: "On your list already, so nothing is added",
                })}
            </span>
          </div>
          {teamPrice && (
            <p aria-live="polite" className="text-muted-foreground text-sm">
              {teamPrice}
            </p>
          )}
        </Field>
        {groups.length > 0 && (
          <TeamField label={t("Their team")} onChange={setGroupId} teams={groups} value={groupId}>
            {runs && <NativeSelectOption value="">{t("No team")}</NativeSelectOption>}
          </TeamField>
        )}
        {children}
      </StepPage>
    </form>
  );
}
