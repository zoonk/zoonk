const READY = Promise.resolve(true);

/** Settles once every screen's styles are in the page; at once where the page loaded them up front. */
export function fullStylesReady(): Promise<boolean> {
  // `PageStylesRoot`'s script sets it when a page loaded only its own sheet: true once every
  // screen's sheet is in, false when it failed.
  const loading: unknown = Reflect.get(globalThis, "zoonkFullStyles");
  return loading instanceof Promise ? loading.then(Boolean) : READY;
}
