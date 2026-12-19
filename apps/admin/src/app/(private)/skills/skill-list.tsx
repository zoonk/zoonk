import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listSkills } from "@/data/skills/list-skills";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { type LibraryVisibility } from "@zoonk/db";
import { getSkillListQueryParams, parseSkillListFilters } from "./_utils/skill-list-params";
import { SkillRow } from "./skill-row";

const columns: AdminTableColumn[] = [
  { label: "Skill", twoLines: true },
  { align: "right", label: "Lessons", phone: "fact" },
  { align: "right", label: "Practice questions", phone: "hide", size: "wide" },
  { align: "right", label: "Learners", phone: "hide" },
];

/** Resolves the URL into primitive filters so each list state is its own cache entry. */
export async function SkillList({ searchParams }: Pick<PageProps<"/skills">, "searchParams">) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const filters = parseSkillListFilters(params);

  return (
    <CachedSkillList
      includeMerged={filters.includeMerged}
      language={filters.language}
      limit={limit}
      page={page}
      search={filters.search}
      visibility={filters.visibility}
    />
  );
}

async function CachedSkillList({
  includeMerged,
  language,
  limit,
  page,
  search,
  visibility,
}: {
  includeMerged: boolean;
  language?: string;
  limit: number;
  page: number;
  search?: string;
  visibility?: LibraryVisibility;
}) {
  "use cache: private";

  const {
    skills,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) =>
      listSkills({ includeMerged, language, limit, offset, search, visibility }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={emptyListLabel({ noun: "skills", search })}
        isEmpty={skills.length === 0}
      >
        {skills.map((skill) => (
          <SkillRow key={skill.id} skill={skill} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/skills"
        limit={limit}
        page={shownPage}
        queryParams={getSkillListQueryParams({ includeMerged, language, visibility })}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function SkillListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
