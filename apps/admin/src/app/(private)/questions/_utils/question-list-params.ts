import { readQueryParam } from "@/lib/query-param";

type SearchParams = Awaited<PageProps<"/questions">["searchParams"]>;

type QuestionListFilters = { includeExcluded: boolean };

export function parseQuestionListFilters(params: SearchParams): QuestionListFilters {
  return { includeExcluded: readQueryParam(params.excluded) === "show" };
}

export function getQuestionListQueryParams(filters: QuestionListFilters) {
  return { excluded: filters.includeExcluded ? "show" : undefined };
}
