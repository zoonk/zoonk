import { AdminCheckDate } from "@/components/admin-check-date";
import { AdminJson } from "@/components/admin-json";
import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { STAT_TILES_CLASS, StatTile } from "@/components/stat-tile";
import { type AdminPublicSource } from "@/data/sources/get-source";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate, formatDateTime } from "@/lib/format";
import { LINK_CLASS } from "@/lib/link-class";
import { CalendarClockIcon, GraduationCapIcon, ListChecksIcon, UsersIcon } from "lucide-react";

const SOURCE_LINK_CLASS = `${LINK_CLASS} break-all`;

/** What depends on the source, and when Zoonk looks at it next. */
export async function SourceTotals({ source }: { source: AdminPublicSource }) {
  const timeZone = await getAdminTimeZone();

  return (
    <div className={STAT_TILES_CLASS}>
      <StatTile
        icon={<GraduationCapIcon />}
        title="Exams"
        value={source._count.examBlueprints.toLocaleString("en")}
      />

      <StatTile
        icon={<ListChecksIcon />}
        title="Practice questions"
        value={source._count.items.toLocaleString("en")}
      />

      <StatTile
        icon={<UsersIcon />}
        title="Learners"
        value={source._count.learnerSources.toLocaleString("en")}
      />

      <StatTile
        detail={<AdminCheckDate date={source.validUntil} kind="valid-until" prefix="Good until " />}
        icon={<CalendarClockIcon />}
        plainValue
        title="Last checked"
        value={source.fetchedAt ? formatDate(source.fetchedAt, { timeZone }) : "Never"}
      />
    </div>
  );
}

export async function SourceChecking({ source }: { source: AdminPublicSource }) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminSection title="Checking for changes">
      <DetailFields>
        <DetailField label="Link" mono={false}>
          {source.url ? (
            <a className={SOURCE_LINK_CLASS} href={source.url} rel="noreferrer" target="_blank">
              {source.url}
            </a>
          ) : null}
        </DetailField>
        <DetailField label="Last checked" mono={false}>
          {source.fetchedAt ? formatDateTime(source.fetchedAt, { timeZone }) : null}
        </DetailField>
        <DetailField label="Good until" mono={false}>
          <AdminCheckDate date={source.validUntil} dateTime kind="valid-until" />
        </DetailField>
        <DetailField label="Next check" mono={false}>
          <AdminCheckDate date={source.nextCheckAt} dateTime kind="next-check" />
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}

/** The words Zoonk kept from the page or file, as a reader would read them. */
export function SourceText({ source }: { source: AdminPublicSource }) {
  const { excerpt, textLength } = source;

  if (!excerpt) {
    return (
      <AdminSection title="What Zoonk read from it">
        <AdminSectionEmpty>No text was read from this source.</AdminSectionEmpty>
      </AdminSection>
    );
  }

  return (
    <AdminSection
      description={
        textLength > excerpt.length
          ? `The first ${excerpt.length.toLocaleString("en")} characters.`
          : undefined
      }
      title={`What Zoonk read from it (${textLength.toLocaleString("en")} characters)`}
    >
      <p className="max-w-2xl text-sm leading-6 whitespace-pre-line">{excerpt}</p>
    </AdminSection>
  );
}

export async function SourceDetails({ source }: { source: AdminPublicSource }) {
  const timeZone = await getAdminTimeZone();

  return (
    <>
      <AdminSection title="Details">
        <DetailFields>
          <DetailField label="File type">{source.mimeType}</DetailField>
          <DetailField label="Content hash">{source.contentHash}</DetailField>
          <DetailField label="Created" mono={false}>
            {formatDateTime(source.createdAt, { timeZone })}
          </DetailField>
          <DetailField label="Updated" mono={false}>
            {formatDateTime(source.updatedAt, { timeZone })}
          </DetailField>
        </DetailFields>
      </AdminSection>

      <AdminSection title="As stored">
        <div className="flex flex-col">
          <AdminJson label="Reuse policy" value={source.reusePolicy} />
          <AdminJson label="Structure" value={source.structure} />
        </div>
      </AdminSection>
    </>
  );
}
