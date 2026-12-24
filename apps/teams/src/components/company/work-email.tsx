"use client";

import { StepPage } from "@/components/steps/step-page";
import { readSiteAction } from "@/lib/actions/start-actions";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { type CompanySite } from "@zoonk/core/teams/company/read-company-site";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";

type Page = CompanyStart["pages"][number];

function OwnPages({ onPage, pages }: { onPage: (page: Page) => void; pages: Page[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Or one you already have on Zoonk")}</PageSectionTitle>
      <ListGroup>
        {pages.map((page) => (
          <ListRowButton key={page.id} onClick={() => onPage(page)}>
            <ListRowLeading>
              <CompanyMark
                className="size-8"
                color={page.color}
                logo={page.logo}
                name={page.name}
              />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{page.name}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** The one question before we read a company's site ourselves. */
export function WorkEmail({
  domain,
  onFound,
  onPage,
  pages,
}: {
  /** Their email's own domain, when it already says where their company's site is. */
  domain: string | null;
  /** Null when there's no site to read. */
  onFound: (site: CompanySite | null) => void;
  onPage: (page: Page) => void;
  pages: Page[];
}) {
  const t = useExtracted();
  const id = useId();
  const [typed, setTyped] = useState(domain ?? "");
  const [reading, startTransition] = useTransition();
  const title = t("What’s your company’s website or work email?");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        startTransition(async () => {
          // A site that doesn't answer is no reason to stop: they type the name themselves.
          const { data: site } = await safeAsync(() => readSiteAction(typed.trim()));
          onFound(site);
        });
      }}
    >
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions
              secondary={
                <Button
                  disabled={reading}
                  onClick={() => onFound(null)}
                  size="xl"
                  type="button"
                  variant="outline"
                >
                  {t({
                    description:
                      "[button] Answers “What’s your company’s website or work email?”: the company has neither.",
                    message: "We don’t have one",
                  })}
                </Button>
              }
            >
              <EnterButton busy={reading} disabled={!typed.includes(".")} type="submit">
                {t("Continue")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        title={<label htmlFor={id}>{title}</label>}
      >
        <Input
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect="off"
          id={id}
          inputMode="email"
          onChange={(event) => setTyped(event.target.value)}
          placeholder="you@company.com"
          spellCheck={false}
          value={typed}
        />
        {pages.length > 0 && <OwnPages onPage={onPage} pages={pages} />}
      </StepPage>
    </form>
  );
}
