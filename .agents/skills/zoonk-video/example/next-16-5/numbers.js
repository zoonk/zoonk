// The Next.js 16.5 upgrade post: clean `next build` medians per app (3 alternating runs each, Apple M4 Max),
// the best cached-compile and disk-cache changes, and CI's E2E build memory. Copy this file to start a card.
window.NUMBERS = {
  name: "next-16-5-builds",
  unit: "s",
  digits: 1,
  rows: [
    { key: "main", before: 61.254, after: 37.685 },
    { key: "api", before: 23.891, after: 17.358 },
    { key: "evals", before: 20.21, after: 12.008 },
    { key: "admin", before: 13.072, after: 10.876 },
    { key: "blog", before: 7.841, after: 5.503 },
  ],
  copy: {
    en: {
      kicker: "Next.js <b>16.4.6 → 16.5.0</b> · Turbopack",
      title: "Same code, no config changes.<br>Our builds got faster.",
      chart: "Clean production build, seconds",
      rows: { main: "Web app", api: "API", evals: "Evals", admin: "Admin", blog: "Blog" },
      series: ["16.4.6", "16.5.0"],
      stats: [
        { value: "−58%", what: "compile time from a warm cache (web app)" },
        { value: "−14%", what: "build cache on disk (web app)" },
        { value: "−24%", what: "peak build memory in CI" },
      ],
      foot: "Median of 3 clean <code>next build</code> runs per app, versions alternated · Apple M4 Max<br>CI: E2E build of the web app + API, median peak RSS 4.5 → 3.4 GiB",
    },
    pt: {
      kicker: "Next.js <b>16.4.6 → 16.5.0</b> · Turbopack",
      title: "Mesmo código, nenhuma config nova.<br>Nossos builds ficaram mais rápidos.",
      chart: "Build de produção do zero, em segundos",
      rows: { main: "App web", api: "API", evals: "Evals", admin: "Admin", blog: "Blog" },
      series: ["16.4.6", "16.5.0"],
      stats: [
        { value: "−58%", what: "no tempo de compilação com cache (app web)" },
        { value: "−14%", what: "no cache de build em disco (app web)" },
        { value: "−24%", what: "no pico de memória do build no CI" },
      ],
      foot: "Mediana de 3 execuções de <code>next build</code> do zero por app, versões alternadas · Apple M4 Max<br>CI: build E2E do app web + API, pico de RSS mediano 4,5 → 3,4 GiB",
    },
  },
};
