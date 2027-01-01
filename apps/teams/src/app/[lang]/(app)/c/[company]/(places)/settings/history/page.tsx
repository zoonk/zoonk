import { EmptyPlace } from "@/components/app/empty-place";
import { HistoryRows } from "@/components/settings/history-rows";
import { SettingsPage } from "@/components/settings/settings-page";
import { DATA_PATH, HISTORY_PATH } from "@/components/settings/settings-places";
import { getCompanyPath } from "@/lib/company-paths";
import { getHistoryWords } from "@/lib/history-words";
import { getMyPlace } from "@/lib/my-company";
import { getHistory } from "@/lib/reads";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon, HistoryIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/history">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Change history") };
}

type Entry = Awaited<ReturnType<typeof getHistory>>["entries"][number];

/** A page loaded again is noted again. In a row it's one visit here, and the export has each. */
function isSameVisit(entry: Entry, later: Entry | undefined): boolean {
  return (
    entry.kind === "openPerson" &&
    later?.kind === "openPerson" &&
    entry.about === later.about &&
    entry.personName === later.personName
  );
}

async function Entries({ after, company }: { after?: string; company: string }) {
  const locale = await getAppLocale();

  const [t, words, { entries, next }] = await Promise.all([
    getExtracted(),
    getHistoryWords(locale),
    getHistory(company, after),
  ]);

  if (entries.length === 0) {
    return <EmptyPlace icon={HistoryIcon} title={t("Nothing yet")} />;
  }

  return (
    <>
      <HistoryRows
        rows={entries
          .filter((entry, index) => !isSameVisit(entry, entries[index - 1]))
          .map((entry) => ({
            at: entry.at,
            id: entry.id,
            person:
              entry.personId && entry.look
                ? { id: entry.personId, look: entry.look, name: entry.personName ?? "" }
                : null,
            what: words.toWhat(entry),
            who: words.toWho(entry),
          }))}
      />
      {next && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={`${getCompanyPath(company, HISTORY_PATH)}?after=${next}`}
        >
          {t({ description: "Leads to earlier changes in a long list.", message: "Earlier" })}
        </LearnLink>
      )}
    </>
  );
}

async function Export({ params }: Pick<Props, "params">) {
  const [t, locale, { address }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMyPlace({ params, place: "settings" }),
  ]);

  const { entries } = await getHistory(address);

  return entries.length === 0 ? null : (
    <a
      className={buttonVariants({ size: "bar", variant: "outline" })}
      download
      href={getPathname({ href: getCompanyPath(address, "/settings/history/export"), locale })}
    >
      <DownloadIcon aria-hidden="true" />
      {t({ description: "Downloads the history as a table.", message: "Export" })}
    </a>
  );
}

export default async function HistoryPage({ params, searchParams }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      actions={<Export params={params} />}
      inside={{ label: t("Your data"), path: DATA_PATH }}
      params={params}
      render={async ({ address }) => {
        const { after } = await searchParams;
        return <Entries after={typeof after === "string" ? after : undefined} company={address} />;
      }}
      title={t("Change history")}
    />
  );
}
