"use client";

import { AfterPage } from "@/components/app/company-context";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { useSideColumn } from "@zoonk/learn/_utils/use-side-column";
import { NO_WAY_BACK } from "@zoonk/learn/shell/learn-shell";
import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";
import { useSettingsPlaces } from "./settings-places";

type Place = ReturnType<typeof useSettingsPlaces>[number];

function RowWords({ icon: Icon, label }: Place) {
  return (
    <>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
    </>
  );
}

/** Beside the page a row opens, the row's fill says it's open. */
function Chevron() {
  return (
    <span className={cn("flex", NO_WAY_BACK.beside.back)}>
      <RowChevron />
    </span>
  );
}

/** The one open beside the list, by its own page or one inside it. */
function useOpenPlace(company: string, places: readonly Place[]): string | null {
  const pathname = usePathname();
  const hasPane = useSideColumn();
  const root = getCompanyPath(company, "/settings");

  if (pathname === root) {
    return hasPane ? (places[0]?.path ?? null) : null;
  }

  const open = places.find(({ path }) => {
    const href = getCompanyPath(company, path);
    return pathname === href || pathname.startsWith(`${href}/`);
  });

  return open ? (open.inside ?? open.path) : null;
}

function Rows() {
  const { company } = useParams<{ company: string }>();
  const places = useSettingsPlaces();
  const open = useOpenPlace(company, places);

  return (
    <div className="flex flex-col">
      {places
        .filter(({ inside }) => !inside)
        .map((place) => (
          <ListRowLink
            current={place.path === open}
            end={<Chevron />}
            href={getCompanyPath(company, place.path)}
            key={place.path}
          >
            <RowWords {...place} />
          </ListRowLink>
        ))}
    </div>
  );
}

/** Drawn as the list is, before the address says whose company it leads into. */
function PendingRows() {
  return (
    <div className="flex flex-col">
      {useSettingsPlaces()
        .filter(({ inside }) => !inside)
        .map((place) => (
          <ListRow key={place.path}>
            <RowWords {...place} />
            <Chevron />
          </ListRow>
        ))}
    </div>
  );
}

function BackHome() {
  const t = useExtracted();
  const { company } = useParams<{ company: string }>();
  return (
    <PlaceBack
      href={getCompanyPath(company)}
      label={t({ description: "[app-home] The first page of a company's app.", message: "Home" })}
    />
  );
}

export function SettingsList() {
  const t = useExtracted();

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PageTopBar
        back={
          <div className={NO_WAY_BACK.computer.back}>
            <AfterPage
              fallback={
                <BackLink
                  aria-label={t({
                    description: "[app-home] The first page of a company's app.",
                    message: "Home",
                  })}
                >
                  {t({
                    description: "[app-home] The first page of a company's app.",
                    message: "Home",
                  })}
                </BackLink>
              }
            >
              <BackHome />
            </AfterPage>
          </div>
        }
        className={NO_WAY_BACK.computer.bare}
      />
      <Page measure="column">
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{t("Settings")}</PageTitle>
          </PageHeaderContent>
        </PageHeader>
        <nav aria-label={t("Settings")}>
          <AfterPage fallback={<PendingRows />}>
            <Rows />
          </AfterPage>
        </nav>
      </Page>
    </div>
  );
}
