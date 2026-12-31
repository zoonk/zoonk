import { canSearch } from "@/lib/can-open";
import { getChildSchools } from "@/lib/child-schools";
import { getCurrentSchool } from "@/lib/current-school";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { Suspense } from "react";
import { SearchButton, SearchGlass } from "../search/search-button";
import { OwnSchoolOnly } from "./own-school-only";

async function Find({ children }: { children: React.ReactNode }) {
  const [current, mine, childSchools] = await Promise.all([
    getCurrentSchool(),
    getMySchools(),
    getChildSchools(),
  ]);

  return (
    canSearch({ areas: current?.areas, isStudent: mine?.kind === "student" }) && (
      <OwnSchoolOnly childIds={Object.keys(childSchools)}>{children}</OwnSchoolOnly>
    )
  );
}

/** The field over a computer's menu. */
export function SideSearch() {
  return (
    <Find>
      <SearchButton />
    </Find>
  );
}

/** The glass beside the face at the top of a phone. */
export function BarSearch() {
  return (
    <Suspense fallback={null}>
      <Find>
        <SearchGlass />
      </Find>
    </Suspense>
  );
}
