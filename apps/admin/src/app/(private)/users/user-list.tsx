import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listUsers } from "@/data/users/list-users";
import { buildAdminHref } from "@/lib/admin-href";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { type UserSort, getUserSortQueryValue, parseUserSort } from "@/lib/user-sort";
import { UserRow } from "./user-row";

function userColumns({
  search,
  sort = parseUserSort(),
}: {
  search?: string;
  sort?: UserSort;
}): AdminTableColumn[] {
  const sortBy = (column: UserSort) => ({
    href: buildAdminHref({
      params: { search, sort: getUserSortQueryValue(column) },
      path: "/users",
    }),
    isActive: sort === column,
  });

  return [
    { label: "User", twoLines: true },
    { label: "Plan", phone: "fact" },
    {
      align: "right",
      label: "Brain Power",
      phone: sort === "brain-power" ? "fact" : "hide",
      sort: sortBy("brain-power"),
    },
    { align: "right", label: "Last active", phone: "hide" },
    {
      align: "right",
      label: "Joined",
      phone: sort === "newest-signups" ? "fact" : "hide",
      sort: sortBy("newest-signups"),
    },
  ];
}

export async function UserList({
  searchParams,
}: {
  searchParams: PageProps<"/users">["searchParams"];
}) {
  const params = await searchParams;
  const { page, limit, search } = parseSearchParams(params);
  const sort = parseUserSort(params.sort);

  return <CachedUserList limit={limit} page={page} search={search} sort={sort} />;
}

/** Normalized values keep each cache key the same across both runtime-prefetch passes. */
async function CachedUserList({
  limit,
  page,
  search,
  sort,
}: {
  limit: number;
  page: number;
  search?: string;
  sort: UserSort;
}) {
  "use cache: private";

  const {
    users,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listUsers({ limit, offset, search, sort }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={userColumns({ search, sort })}
        emptyLabel={emptyListLabel({ noun: "users", search })}
        isEmpty={users.length === 0}
      >
        {users.map((user) => (
          <UserRow key={user.id} user={user} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/users"
        limit={limit}
        page={shownPage}
        queryParams={{ sort: getUserSortQueryValue(sort) }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function UserListSkeleton() {
  return <AdminTableColumnsSkeleton columns={userColumns({})} />;
}
