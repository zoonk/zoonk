import { AdminGallery, AdminGalleryCard } from "@/components/admin-gallery";
import { AdminSectionEmpty } from "@/components/admin-section";
import { MediaPreview } from "@/components/media-preview";
import { AdminPagination } from "@/components/pagination";
import { type ListedMindMap, listMindMaps } from "@/data/mind-maps/list-mind-maps";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { getPersonName } from "@/lib/learner-label";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";

export async function MindMapList({ searchParams }: Pick<PageProps<"/mind-maps">, "searchParams">) {
  const { limit, page } = parseSearchParams(await searchParams);

  const {
    maps,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({ limit, load: ({ offset }) => listMindMaps({ limit, offset }), page });

  if (maps.length === 0) {
    return <AdminSectionEmpty>No mind maps yet.</AdminSectionEmpty>;
  }

  return (
    <>
      <AdminGallery>
        {maps.map((map) => (
          <MindMapCard key={map.id} map={map} />
        ))}
      </AdminGallery>

      <AdminPagination
        basePath="/mind-maps"
        limit={limit}
        page={shownPage}
        totalPages={totalPages}
      />
    </>
  );
}

async function MindMapCard({ map }: { map: ListedMindMap }) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminGalleryCard
      facts={[
        getPersonName(map.maker, { unnamed: map.maker?.email }),
        formatDate(map.madeAt, { timeZone }),
      ]}
      href={`/mind-maps/${map.id}`}
      mark={<PersonAvatar person={map.maker?.isAnonymous ? null : map.maker} />}
      title={map.title}
    >
      <MediaPreview
        asset={{ ...map, kind: "image", url: map.thumbnailUrl ?? map.imageUrl }}
        shape="square"
        size="card"
      />
    </AdminGalleryCard>
  );
}
