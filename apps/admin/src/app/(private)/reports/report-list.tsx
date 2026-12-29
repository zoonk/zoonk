import { AdminSectionEmpty, AdminSectionSkeleton } from "@/components/admin-section";
import { CompanyLogo } from "@/components/company-logo";
import { Link } from "@/components/link";
import { StateMark } from "@/components/state-mark";
import { type ReportedBrand, type ReportedPerson, listReports } from "@/data/reports/list-reports";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { getPersonAddress } from "@zoonk/core/people/addresses/person-addresses";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { getMainPageUrl } from "@zoonk/utils/url";
import { KeepButton, RestoreButton, TakeDownButton } from "./report-buttons";
import { REPORT_REASONS } from "./report-reasons";

type Report = ReportedPerson["reports"][number];

function ReportRow({ report, timeZone }: { report: Report; timeZone: string }) {
  const { byOwner, createdAt, project, reason, reporter, words } = report;

  return (
    <li className="flex flex-col gap-1 py-3">
      <span className="font-medium">
        {byOwner ? "Asks us to look again" : REPORT_REASONS[reason]}
      </span>
      {words ? <span className="wrap-anywhere">{words}</span> : null}
      <span className="text-muted-foreground text-xs">
        <FactSegments
          facts={[
            project ? project.title : null,
            byOwner ? null : (reporter?.name ?? "Not signed in"),
            formatDate(createdAt, { timeZone }),
          ]}
        />
      </span>
    </li>
  );
}

function Reported({
  actions,
  mark,
  reports,
  state,
  timeZone,
  title,
  words,
}: {
  actions: React.ReactNode;
  mark: React.ReactNode;
  reports: readonly Report[];
  state?: React.ReactNode;
  timeZone: string;
  title: React.ReactNode;
  words?: readonly string[] | null;
}) {
  return (
    <section className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          {mark}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold wrap-anywhere">{title}</h2>
            {state ? <p className="text-xs">{state}</p> : null}
          </div>
        </div>
        <div className="flex gap-2">{actions}</div>
      </div>

      {words ? (
        <ul className="bg-muted mt-2 flex flex-col gap-1 rounded-lg p-3 text-sm wrap-anywhere">
          {words.map((text, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Two rows may say the same words, and nothing reorders them.
            <li key={index}>{text}</li>
          ))}
        </ul>
      ) : null}

      <ul className="divide-y text-sm">
        {reports.map((report) => (
          <ReportRow key={report.id} report={report} timeZone={timeZone} />
        ))}
      </ul>
    </section>
  );
}

function Person({ reported, timeZone }: { reported: ReportedPerson; timeZone: string }) {
  const { person, reports, words } = reported;
  const { id, image, name, profile, username } = person;
  const isDown = Boolean(profile?.removedAt);
  const target = { id, kind: "person" } as const;

  return (
    <Reported
      actions={
        isDown ? (
          <>
            <KeepButton isDown name={name} target={target} />
            <RestoreButton name={name} personId={id} />
          </>
        ) : (
          <>
            <KeepButton name={name} target={target} />
            <TakeDownButton name={name} personId={id} />
          </>
        )
      }
      mark={<PersonAvatar person={{ image, name }} size="default" />}
      reports={reports}
      state={isDown ? <StateMark state="taken_down" tone="failed" /> : null}
      timeZone={timeZone}
      title={
        isDown || !username ? (
          <Link className="underline-offset-3 hover:underline" href={`/users/${id}`}>
            {name}
          </Link>
        ) : (
          <a
            className="hit-area relative underline-offset-3 hover:underline"
            href={getPersonAddress(username).url}
            rel="noreferrer"
            target="_blank"
          >
            {name}
          </a>
        )
      }
      words={words}
    />
  );
}

function Brand({ reported, timeZone }: { reported: ReportedBrand; timeZone: string }) {
  const { brand, reports } = reported;

  return (
    <Reported
      actions={<KeepButton name={brand.name} target={{ id: brand.id, kind: "brand" }} />}
      mark={<CompanyLogo logo={brand.logo} name={brand.name} />}
      reports={reports}
      state={
        <Link
          className="text-muted-foreground underline-offset-3 hover:underline"
          href={`/companies?search=${encodeURIComponent(brand.name)}`}
        >
          Company pages
        </Link>
      }
      timeZone={timeZone}
      title={
        <a
          className="hit-area relative underline-offset-3 hover:underline"
          href={getMainPageUrl({ locale: "", path: `/b/${brand.slug}` })}
          rel="noreferrer"
          target="_blank"
        >
          {brand.name}
        </a>
      }
    />
  );
}

export async function ReportList() {
  const [timeZone, { brands, people }] = await Promise.all([getAdminTimeZone(), listReports()]);

  if (brands.length + people.length === 0) {
    return <AdminSectionEmpty>Nobody reported a page.</AdminSectionEmpty>;
  }

  return (
    <div className="flex max-w-2xl flex-col gap-10">
      {people.map((reported) => (
        <Person key={reported.person.id} reported={reported} timeZone={timeZone} />
      ))}
      {brands.map((reported) => (
        <Brand key={reported.brand.id} reported={reported} timeZone={timeZone} />
      ))}
    </div>
  );
}

export function ReportListSkeleton() {
  return <AdminSectionSkeleton rows={2} />;
}
