import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { canChangeRules, canKeepClasses, canOpenSettings, canSeeContract } from "./can-open";

const ID = /^[\da-f]{8}-[\da-f]{4}-/u;

/** What each page that a menu opens needs in a school. The rest are about one thing of one school. */
const OPENS: Record<string, (areas: SchoolAreas) => boolean> = {
  "/classes": ({ classes }) => classes !== undefined,
  "/help": () => true,
  "/people": ({ people }) => people === "change",
  "/people/invite": ({ roles }) => roles === "change",
  "/results": ({ results }) => results !== undefined,
  "/settings": canOpenSettings,
  "/settings/ai": canChangeRules,
  "/settings/contract": canSeeContract,
  "/settings/grading": canChangeRules,
  "/settings/history": ({ history }) => history !== undefined,
  "/settings/roles": ({ roles }) => roles !== undefined,
  "/settings/school": canChangeRules,
  "/settings/students": canChangeRules,
  "/settings/talk": canChangeRules,
  "/settings/tools": canChangeRules,
  "/settings/year": canKeepClasses,
  "/settings/year/days": canKeepClasses,
};

/** `/people/<id>` is one school's person, so in another school the closest place is `/people`. */
function listPlaces(pathname: string): string[] {
  const parts = pathname.split("/").filter(Boolean);
  const own = parts.findIndex((part) => ID.test(part));
  const shared = own === -1 ? parts : parts.slice(0, own);

  return shared.map((_, index) => `/${shared.slice(0, shared.length - index).join("/")}`);
}

/** Where someone lands in another school: the same page when it's theirs there, or the closest one. */
export function getSamePlace({
  areas,
  pathname,
}: {
  areas: SchoolAreas;
  pathname: string;
}): string {
  return listPlaces(pathname).find((place) => OPENS[place]?.(areas)) ?? "/today";
}
