import {
  AdminDetailBody,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { Link } from "@/components/link";
import { MediaPreview } from "@/components/media-preview";
import { type AdminMindMap, getMindMap } from "@/data/mind-maps/get-mind-map";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { getPersonName } from "@/lib/learner-label";
import { LINK_CLASS } from "@/lib/link-class";
import { readRecord } from "@/lib/read-record";
import { Button } from "@zoonk/ui/components/button";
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
        actions={
          map.slug ? (
            <Button
              nativeButton={false}
              render={
                <a
                  href={getMainPageUrl({ locale: map.language, path: `/map/${map.slug}` })}
                  rel="noreferrer"
                  target="_blank"
                />
              }
              size="bar"
              variant="outline"
            >
              See it as learners do
            </Button>
          ) : null
        }
        facts={[
          { content: <MindMapMaker map={map} />, key: "maker" },
          formatDate(map.madeAt, { timeZone }),
          languageName(map.language),
          map.course && {
            content: (
              <Link className={LINK_CLASS} href={`/courses/${map.course.id}`}>
                {map.course.title}
              </Link>
            ),
            key: "course",
          },
        ]}
        parents={MIND_MAP_PARENTS}
        title={map.title}
      />

      <AdminDetailBody>
        {/* As wide as the page allows: a map's small print is what staff open it to read. */}
        <MediaPreview
          alt={map.title}
          asset={{ ...map, kind: "image", url: map.imageUrl }}
          className="max-h-none w-full max-w-4xl"
          size="full"
        />
      </AdminDetailBody>
    </>
  );
}

function MindMapMaker({ map: { maker } }: { map: AdminMindMap }) {
  const name = getPersonName(maker, { unnamed: maker?.email });

  return maker ? (
    <Link className={LINK_CLASS} href={`/users/${maker.id}`}>
      {name}
    </Link>
  ) : (
    name
  );
}

function MindMapDetailSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={MIND_MAP_PARENTS} />

      <AdminDetailBody>
        <Skeleton className="aspect-square w-full max-w-4xl rounded-xl" />
      </AdminDetailBody>
    </>
  );
}
