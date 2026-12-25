/** Measures now, and again whenever one of `elements` changes size or a font finishes loading. */
export function watchLayout(measure: () => void, elements: Iterable<Element | null>) {
  measure();
  const observer = new ResizeObserver(measure);

  for (const element of elements) {
    if (element) {
      observer.observe(element);
    }
  }

  document.fonts.addEventListener("loadingdone", measure);

  return () => {
    observer.disconnect();
    document.fonts.removeEventListener("loadingdone", measure);
  };
}
