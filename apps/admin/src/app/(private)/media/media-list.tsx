import { AdminGallery, AdminGalleryCard } from "@/components/admin-gallery";
import { AdminSectionEmpty } from "@/components/admin-section";
import { MediaPreview } from "@/components/media-preview";
import { AdminPagination } from "@/components/pagination";
import { type ListedMediaAsset, listMedia } from "@/data/media/list-media";
import { languageName } from "@/lib/language-filter";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { formatMediaUsage } from "./_utils/media-format";
import { parseMediaListFilters } from "./_utils/media-list-params";

export async function MediaList({ searchParams }: Pick<PageProps<"/media">, "searchParams">) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const { kind, visibility } = parseMediaListFilters(params);

  const {
    assets,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listMedia({ kind, limit, offset, visibility }),
    page,
  });

  if (assets.length === 0) {
    return <AdminSectionEmpty>No media yet.</AdminSectionEmpty>;
  }

  return (
    <>
      <AdminGallery>
        {assets.map((asset) => (
          <MediaCard asset={asset} key={asset.id} />
        ))}
      </AdminGallery>

      <AdminPagination
        basePath="/media"
        limit={limit}
        page={shownPage}
        queryParams={{ kind, visibility }}
        totalPages={totalPages}
      />
    </>
  );
}

function MediaCard({ asset }: { asset: ListedMediaAsset }) {
  return (
    <AdminGalleryCard
      href={`/media/${asset.id}`}
      note={[
        asset.language ? languageName(asset.language) : null,
        formatMediaUsage(asset.totals.steps),
      ]
        .filter(Boolean)
        .join(FACT_SEPARATOR)}
      title={asset.usedIn ?? "Not in a lesson"}
    >
      <MediaPreview asset={asset} size="card" />
    </AdminGalleryCard>
  );
}
