import { AdminSection } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { Link } from "@/components/link";
import { type AdminPrivateSource } from "@/data/sources/get-source";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime } from "@/lib/format";
import { LINK_CLASS } from "@/lib/link-class";

/** A private upload's metadata only: its title, text and file are personal data. */
export async function SourcePrivateDetails({ source }: { source: AdminPrivateSource }) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminSection
      description="This file belongs to one learner. Its contents are personal data and aren't shown."
      title="Details"
    >
      <DetailFields>
        <DetailField label="Owner">
          {source.owner ? (
            <Link className={LINK_CLASS} href={`/users/${source.owner.id}`}>
              {source.owner.name || source.owner.email}
            </Link>
          ) : null}
        </DetailField>
        <DetailField label="Uploaded" mono={false}>
          {source.fetchedAt ? formatDateTime(source.fetchedAt, { timeZone }) : null}
        </DetailField>
        <DetailField label="Updated" mono={false}>
          {formatDateTime(source.updatedAt, { timeZone })}
        </DetailField>
        <DetailField label="Learners">
          {source._count.learnerSources.toLocaleString("en")}
        </DetailField>
        <DetailField label="Exams read from it">
          {source._count.examBlueprints.toLocaleString("en")}
        </DetailField>
        <DetailField label="Practice questions citing it">
          {source._count.items.toLocaleString("en")}
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}
