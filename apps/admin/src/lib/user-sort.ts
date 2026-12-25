import { readEnumQueryParam } from "@/lib/query-param";

const defaultUserSort = "newest-signups";
const userSorts = [defaultUserSort, "brain-power"] as const;

export type UserSort = (typeof userSorts)[number];

export function parseUserSort(value?: string | string[]): UserSort {
  return readEnumQueryParam({ allowed: userSorts, value }) ?? defaultUserSort;
}

export function getUserSortQueryValue(sort: UserSort): string | undefined {
  return sort === defaultUserSort ? undefined : sort;
}
