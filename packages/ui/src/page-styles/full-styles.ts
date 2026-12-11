const READY = Promise.resolve(true);

/** Settles once every screen's styles are in the page; at once where the page loaded them up front. */
export function fullStylesReady(): Promise<boolean> {
  // `PageStylesRoot`'s script sets it when a page loaded only its own sheet: true once every
  // screen's sheet is in, false when it failed.
  const loading: unknown = Reflect.get(globalThis, "zoonkFullStyles");
  return loading instanceof Promise ? loading.then(Boolean) : READY;
}

/**
 * Code a page loads for a later tap, such as a dialog, a menu or a preload: a page's own sheet
 * leaves out its classes (the build looks for `withFullStyles(() => import("…"))`), so it settles
 * once every screen's sheet is in too. If that sheet failed, it settles anyway: a part drawn with
 * some rules missing beats one that never opens.
 */
export function withFullStyles<Module>(importer: () => Promise<Module>): () => Promise<Module> {
  return async () => {
    const [loaded] = await Promise.all([importer(), fullStylesReady()]);
    return loaded;
  };
}
