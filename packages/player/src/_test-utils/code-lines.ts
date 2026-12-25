export function codeLines(block: Element): string[] {
  return [...block.querySelectorAll("[data-slot='code-line'] > div")].map(
    (line) => line.textContent ?? "",
  );
}
