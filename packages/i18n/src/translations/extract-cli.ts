import { extractCatalogs } from "./extract.ts";
import { withCatalogLock } from "./lock.ts";

await withCatalogLock(() => extractCatalogs());
