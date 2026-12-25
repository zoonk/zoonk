import { PermanentDocumentError } from "@zoonk/core/library/sources/fetch-document";
import { safeAsync } from "@zoonk/utils/error";
import { FatalError } from "workflow";

/** A page that can never be downloaded fails at once instead of retrying. */
export async function failPermanently<T>(work: () => Promise<T>): Promise<T> {
  const { data, error } = await safeAsync(work);

  if (error instanceof PermanentDocumentError) {
    throw new FatalError(error.message);
  }

  if (error) {
    throw error;
  }

  return data;
}
