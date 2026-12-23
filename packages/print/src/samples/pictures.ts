function toDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function drawCrest(mark: string): string {
  return toDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 48"><path d="M3 3h34v22c0 11-8 17-17 21C11 42 3 36 3 25z" fill="none" stroke="black" stroke-width="2.4"/>${mark}</svg>`,
  );
}

export const RIVER_CREST = drawCrest(
  `<path d="M9 19c4-4 7-4 11 0s7 4 11 0M9 27c4-4 7-4 11 0s7 4 11 0" fill="none" stroke="black" stroke-width="2.4" stroke-linecap="round"/>`,
);

export const LEAF_CREST = drawCrest(
  `<path d="M20 37V20M20 28c-8 0-10-6-10-12 7 0 10 4 10 12zM20 23c0-8 3-11 10-12 0 8-3 12-10 12z" fill="black" stroke="black" stroke-width="1.6"/>`,
);

export const SUN_CREST = drawCrest(
  `<circle cx="20" cy="21" r="5.5"/><path d="M20 9v4M20 29v4M8 21h4M28 21h4M11.5 12.5l3 3M25.5 26.5l3 3M28.5 12.5l-3 3M14.5 26.5l-3 3" stroke="black" stroke-width="2.2" stroke-linecap="round"/>`,
);

/** Two bars of the same length, the first cut in 4 and the second in 8. */
export const EQUAL_BARS = toDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 46"><g stroke="black" stroke-width="0.8"><g fill="black"><path d="M0.5 1h40v18h-40zM40.5 1h40v18h-40zM80.5 1h40v18h-40z" fill="#d4d4d4"/></g><path d="M120.5 1h39v18h-39z" fill="none"/><path d="M0.5 27h20v18h-20zM20.5 27h20v18h-20zM40.5 27h20v18h-20zM60.5 27h20v18h-20zM80.5 27h20v18h-20zM100.5 27h20v18h-20zM120.5 27h20v18h-20zM140.5 27h19v18h-19z" fill="none"/></g></svg>`,
);
