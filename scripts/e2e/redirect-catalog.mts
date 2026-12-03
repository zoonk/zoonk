import { basename } from "node:path";

type CatalogLoaderContext = { getOptions: () => { directory: string }; resourcePath: string };

function redirectCatalog(this: CatalogLoaderContext) {
  const { directory } = this.getOptions();
  const target = `${directory}/${basename(this.resourcePath)}`;
  // The import lets Turbopack invalidate its cache when the scratch catalog changes.
  return `export { default } from ${JSON.stringify(target)};`;
}

export default redirectCatalog;
