"use client";

import dynamic from "next/dynamic";

/**
 * Each block's code is asked for in the page's HTML, and only for the kind that opens. Next reads
 * the `import()` where it's written here: moved into a helper, it would start after hydration.
 */
export const LazyQuestionBlock = dynamic(() =>
  import("./session-question-block").then((mod) => mod.SessionQuestionBlock),
);

export const LazyScreenBlock = dynamic(() =>
  import("./session-screen-block").then((mod) => mod.SessionScreenBlock),
);

export const LazySessionNext = dynamic(() =>
  import("./session-next-client").then((mod) => mod.SessionNextClient),
);
