"use client";

import { NameField } from "@/components/steps/name-field";
import { StepPage } from "@/components/steps/step-page";
import { openCompanyAction, readSiteAction } from "@/lib/actions/start-actions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { EditFact } from "./fact-sheets";
import { getPlaceName } from "./fact-words";

type Place = Pick<CompanyFacts, "city" | "country" | "region">;
type Page = CompanyStart["pages"][number];

const MOST_LETTERS = 80;
const COUNTRY_ENDINGS: Readonly<Record<string, string>> = { uk: "GB" };
const TWO_LETTERS = 2;

/** "ipe.com.br" is in Brazil, wherever whoever types it happens to be. */
function findPlace(domain: string | null, here: Place): Place {
  const ending = domain?.split(".").at(-1) ?? "";
  const code = COUNTRY_ENDINGS[ending] ?? ending.toUpperCase();

  const names =
    ending.length === TWO_LETTERS &&
    new Intl.DisplayNames("en", { fallback: "none", type: "region" }).of(code);

  return names && code !== here.country ? { city: null, country: code, region: null } : here;
}

/** What their work email says it's called, until they say otherwise: "finch-home.com" is Finch Home. */
function guessName(domain: string | null): string {
  return (domain?.split(".")[0] ?? "")
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Somebody with no email of their company's can type its site in the name's place. */
function findSite(typed: string): string | null {
  return /^[^\s@]+\.[a-z]{2,}$/iu.test(typed) ? typed : null;
}

function OwnPages({ onPick, pages }: { onPick: (page: Page) => void; pages: readonly Page[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Or one you already have on Zoonk")}</PageSectionTitle>
      <ListGroup>
        {pages.map((page) => (
          <ListRowButton key={page.id} onClick={() => onPick(page)}>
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

/**
 * All a company has to say before its first course goes to anybody: its name, and where it is, which we mostly know.
 * Its logo and color come from its site, and the rest waits in Settings.
 */
export function NameCompany({
  backHref,
  language,
  need,
  onOpened,
  place: here,
  start: { pages, personName, workDomain },
}: {
  backHref: string;
  language: SupportedLocale;
  need: string | null;
  /** Resolves once the next page is on its way, so the button stays busy until then. */
  onOpened: (address: string) => Promise<void>;
  place: Place;
  start: CompanyStart;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const id = useId();
  const failed = useChangeSaveFailed();
  const guessed = guessName(workDomain);
  const [name, setName] = useState(guessed);
  const [me, setMe] = useState(personName);
  const [place, setPlace] = useState(() => findPlace(workDomain, here));
  const [isPlacing, setIsPlacing] = useState(false);
  const [opening, startOpening] = useTransition();

  const open = (page?: Page) =>
    startOpening(async () => {
      const typed = name.trim();
      const address = findSite(typed) ?? workDomain;
      // A site that doesn't answer is no reason to stop.
      const { data: site } =
        page || !address ? { data: null } : await safeAsync(() => readSiteAction(address));

      const isGuess = typed === guessed || findSite(typed) !== null;

      const { data: opened } = await safeAsync(() =>
        openCompanyAction({
          ...place,
          color: page?.color ?? site?.color ?? null,
          domain: site?.domain ?? null,
          languages: [language],
          name: page?.name ?? (isGuess ? (site?.name ?? typed) : typed),
          need,
          pageId: page?.id ?? null,
          personName: me.trim(),
          timeZone: getLocalTimeZone(),
          work: [],
        }),
      );

      if (opened?.status === "opened") {
        await safeAsync(() => onOpened(opened.address));
      } else if (opened?.status === "limited") {
        showErrorToast(t("You opened five companies today. Open more tomorrow."));
      } else {
        failed();
      }
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        open();
      }}
    >
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                busy={opening}
                disabled={name.trim() === "" || me.trim() === ""}
                type="submit"
              >
                {t("Continue")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        end={{ href: backHref, label: t("Cancel") }}
        title={
          <label htmlFor={id}>
            {t({
              description: "Title of the page that opens a company, and its field's name.",
              message: "What’s your company called?",
            })}
          </label>
        }
      >
        <div className="flex flex-col gap-3">
          <Input
            autoComplete="organization"
            id={id}
            maxLength={MOST_LETTERS}
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
          <Button
            className="self-start"
            edge="start"
            icon={<MapPinIcon aria-hidden="true" />}
            onClick={() => setIsPlacing(true)}
            size="sm"
            type="button"
            variant="ghost"
          >
            {getPlaceName({ facts: place, locale })}
          </Button>
        </div>
        {personName.trim() === "" && <NameField onChange={setMe} value={me} />}
        {pages.length > 0 && me.trim() !== "" && <OwnPages onPick={open} pages={pages} />}
      </StepPage>
      {isPlacing && (
        <EditFact
          fact="place"
          facts={{
            ...place,
            color: null,
            languages: [language],
            name,
            timeZone: getLocalTimeZone(),
            work: [],
          }}
          onClose={() => setIsPlacing(false)}
          onSave={({ city = null, country = place.country, region = null }) => {
            setPlace({ city, country, region });
            setIsPlacing(false);
          }}
        />
      )}
    </form>
  );
}
