"use client";

import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { makeLinkAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const USUAL = "10";
const DIGITS = /\D/gu;

type Made = { endsAt: Date; url: string };

/** The message is written: they only pick the chat. */
function LinkReady({ company, made }: { company: MyCompany; made: Made }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  const words = t("Join our training at {company}: {url}", {
    company: company.name,
    url: made.url,
  });

  const copy = async () => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(words));

    if (error) {
      showErrorToast(t("Couldn’t copy it. Select the text and copy it."));
    } else {
      showSuccessToast(t("Copied"));
    }
  };

  const send = async () => {
    if ("share" in navigator) {
      // Closing the phone's own sheet rejects too, and nothing went wrong.
      await safeAsync(() => navigator.share({ text: words }));
    } else {
      await copy();
    }
  };

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button
                icon={<CopyIcon aria-hidden="true" />}
                onClick={() => void copy()}
                size="xl"
                variant="outline"
              >
                {t("Copy")}
              </Button>
            }
          >
            <EnterButton onClick={() => void send()}>{t("Send it")}</EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={getCompanyPath(company.address)}
        >
          {t("Done")}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={t("Your link is ready")}
    >
      <p className="bg-muted rounded-xl p-5 leading-7 wrap-anywhere select-all">{words}</p>
      <p className="text-muted-foreground text-sm">
        {t("It works until {day}. Nobody gets in before you say yes.", {
          day: formatDate(made.endsAt, "sentence"),
        })}
      </p>
    </StepPage>
  );
}

export function SendLink({
  company,
  groups,
}: {
  company: MyCompany;
  groups: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange();
  const runs = company.role === "runs" || company.role === "owns";
  const [people, setPeople] = useState(USUAL);
  const [groupId, setGroupId] = useState(runs ? "" : (groups[0]?.id ?? ""));
  const [made, setMade] = useState<Made | null>(null);

  if (made) {
    return <LinkReady company={company} made={made} />;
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
        end={
          <LearnLink
            className={buttonVariants({ variant: "ghost" })}
            href={getCompanyPath(company.address, runs ? "/people/add" : "")}
          >
            {t("Cancel")}
          </LearnLink>
        }
        mark={<CompanyName {...company} />}
        title={t("A link for your group chat")}
      >
        <Field>
          <FieldLabel htmlFor={`${id}-people`}>{t("How many people are in it?")}</FieldLabel>
          <Input
            className="max-w-32"
            id={`${id}-people`}
            inputMode="numeric"
            maxLength={4}
            onChange={(event) => setPeople(event.target.value.replaceAll(DIGITS, ""))}
            value={people}
          />
        </Field>
        {groups.length > 0 && (
          <Field>
            <FieldLabel htmlFor={`${id}-team`}>{t("Their team")}</FieldLabel>
            <NativeSelect
              id={`${id}-team`}
              onChange={(event) => setGroupId(event.target.value)}
              value={groupId}
            >
              {runs && <NativeSelectOption value="">{t("No team")}</NativeSelectOption>}
              {groups.map((group) => (
                <NativeSelectOption key={group.id} value={group.id}>
                  {group.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}
      </StepPage>
    </form>
  );
}
