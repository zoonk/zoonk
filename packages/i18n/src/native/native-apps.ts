/** Zoonk's own app and the schools', on each platform. Their strings stay apart, so neither ships the other's. */
export const NATIVE_APPS = ["learners", "schools"] as const;

export type NativeApp = (typeof NATIVE_APPS)[number];

const SCHOOLS = "schools/";

/** A catalog's name says whose it is: `strings_today`, or `schools/strings_today` for the schools' app. */
export function toCatalogName({ app, file }: { app: NativeApp; file: string }) {
  return app === "schools" ? `${SCHOOLS}${file}` : file;
}

export function readCatalogName(catalog: string): { app: NativeApp; file: string } {
  return catalog.startsWith(SCHOOLS)
    ? { app: "schools", file: catalog.slice(SCHOOLS.length) }
    : { app: "learners", file: catalog };
}
