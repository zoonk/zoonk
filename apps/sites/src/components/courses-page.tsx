import { headers } from "next/headers";
import { Suspense } from "react";

async function RequestTime() {
  await headers();
  return null;
}

/**
 * The home or one of its topics. The courses are their layout's, which stays as someone goes between
 * them. The request names the company, and so the page: Next.js wants a page whose metadata reads the
 * request to read it too.
 */
export function CoursesPage() {
  return (
    <Suspense>
      <RequestTime />
    </Suspense>
  );
}
