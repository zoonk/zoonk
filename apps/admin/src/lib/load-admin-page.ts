type PageSlice = { offset: number; page: number };

/**
 * A page past the end, because its last row was just removed or the URL was edited, loads the last
 * page instead, with the same filters, so staff never land on an empty table with no pages to go
 * back to. Only that case reads twice.
 */
export async function loadAdminPage<Result extends { total: number }>({
  limit,
  load,
  page,
}: {
  limit: number;
  load: (slice: PageSlice) => Promise<Result>;
  page: number;
}): Promise<Result & { page: number; totalPages: number }> {
  const result = await load({ offset: (page - 1) * limit, page });
  const totalPages = Math.ceil(result.total / limit);

  if (page <= totalPages) {
    return { ...result, page, totalPages };
  }

  if (totalPages === 0) {
    return { ...result, page: 1, totalPages };
  }

  const lastPage = await load({ offset: (totalPages - 1) * limit, page: totalPages });

  return { ...lastPage, page: totalPages, totalPages: Math.ceil(lastPage.total / limit) };
}
