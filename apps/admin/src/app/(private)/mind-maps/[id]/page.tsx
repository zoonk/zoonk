import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSection } from "@/components/admin-section";
import { DetailField, DetailFields, DetailFieldsSkeleton } from "@/components/detail-field";
import { Link } from "@/components/link";
import { MediaPreview } from "@/components/media-preview";
import { type AdminMindMap, getMindMap } from "@/data/mind-maps/get-mind-map";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { getPersonName } from "@/lib/learner-label";
import { LINK_CLASS } from "@/lib/link-class";
import { readRecord } from "@/lib/read-record";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getMainPageUrl } from "@zoonk/utils/url";
import { type Metadata } from "next";

export const metadata: Metadata = { title: "Mind map" };

const MIND_MAP_PARENTS = [{ href: "/mind-maps", label: "Mind maps" }];

export default function MindMapDetailPage({ params }: PageProps<"/mind-maps/[id]">) {
  return (
    <AdminDetailPage fallback={<MindMapDetailSkeleton />}>
      <MindMapDetailContent params={params} />
    </AdminDetailPage>
  );
}

async function MindMapDetailContent({ params }: Pick<PageProps<"/mind-maps/[id]">, "params">) {
  const timeZone = await getAdminTimeZone();
  const { id } = await params;
  const map = await readRecord({ id, load: getMindMap });

  return (
    <>
      <AdminDetailHeader
        facts={[languageName(map.language), `Made ${formatDate(map.madeAt, { timeZone })}`]}
        parents={MIND_MAP_PARENTS}
        title={map.title}
      />

      <AdminDetailBody>
        <AdminDetailColumns aside={<MindMapOrigin map={map} />}>
          {/* As wide as the page allows: a map's small print is what staff open it to read. */}
          <MediaPreview
            alt={map.title}
            asset={{ ...map, kind: "image", url: map.imageUrl }}
            className="max-h-none w-full max-w-4xl"
            size="full"
          />
        </AdminDetailColumns>
      </AdminDetailBody>
    </>
  );
}

function MindMapOrigin({ map }: { map: AdminMindMap }) {
  const makerName = getPersonName(map.maker, { unnamed: map.maker?.email });

  return (
    <AdminSection title="Where it came from">
      <DetailFields>
        <DetailField label="Made by">
          {map.maker ? (
            <Link className={LINK_CLASS} href={`/users/${map.maker.id}`}>
              {makerName}
            </Link>
          ) : (
            makerName
          )}
        </DetailField>
        {map.words ? <DetailField label="Asked for">{map.words}</DetailField> : null}
        {map.course ? (
          <DetailField label="Course">
            <Link className={LINK_CLASS} href={`/courses/${map.course.id}`}>
              {map.course.title}
            </Link>
          </DetailField>
        ) : null}
        {map.slug ? (
          <DetailField label="In Zoonk">
            <a
              className={LINK_CLASS}
              href={getMainPageUrl({ locale: map.language, path: `/map/${map.slug}` })}
              rel="noreferrer"
              target="_blank"
            >
              See it as learners do
            </a>
          </DetailField>
        ) : null}
      </DetailFields>
    </AdminSection>
  );
}

function MindMapDetailSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={MIND_MAP_PARENTS} />

      <AdminDetailBody>
        <AdminDetailColumns aside={<DetailFieldsSkeleton rows={2} />}>
          <Skeleton className="aspect-square w-full max-w-4xl rounded-xl" />
        </AdminDetailColumns>
      </AdminDetailBody>
    </>
  );
}
