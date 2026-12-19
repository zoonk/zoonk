import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { type PromptOutcome } from "@/data/prompts/_utils/prompt-outcomes";
import { listPrompts } from "@/data/prompts/list-prompts";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { parsePromptOutcome } from "./_utils/prompt-labels";
import { PromptRow } from "./prompt-row";

const columns: AdminTableColumn[] = [
  { label: "They typed", twoLines: true },
  { label: "Zoonk read it as", phone: "hide", size: "long", twoLines: true },
  { label: "Outcome", phone: "fact", size: "wide" },
  { label: "Who", phone: "hide", size: "text", twoLines: true },
  { align: "right", label: "Date", phone: "hide" },
];

export async function PromptList({ searchParams }: Pick<PageProps<"/prompts">, "searchParams">) {
  const params = await searchParams;
  const { limit, page, search } = parseSearchParams(params);

  return (
    <CachedPromptList
      limit={limit}
      outcome={parsePromptOutcome(params)}
      page={page}
      search={search}
    />
  );
}

async function CachedPromptList({
  limit,
  outcome,
  page,
  search,
}: {
  limit: number;
  outcome?: PromptOutcome;
  page: number;
  search?: string;
}) {
  "use cache: private";

  const {
    prompts,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listPrompts({ limit, offset, outcome, search }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={outcome || search ? "No requests match." : "No requests yet."}
        isEmpty={prompts.length === 0}
      >
        {prompts.map((prompt) => (
          <PromptRow key={prompt.id} prompt={prompt} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/prompts"
        limit={limit}
        page={shownPage}
        queryParams={{ outcome }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function PromptListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
