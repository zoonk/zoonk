import { type Signing } from "@zoonk/core/schools/places/signing-schema";

/** What the frame says to the page around it. Anything else it sends is ignored. */
export const FRAME_NEWS = ["closed", "failed", "signing"] as const;

const VLIBRAS = "https://vlibras.gov.br";
/** Where its address sends its files from. */
const VLIBRAS_FILES = "https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/";

const VLIBRAS_RULES = [
  "default-src 'none'",
  `script-src 'unsafe-inline' 'unsafe-eval' blob: ${VLIBRAS} ${VLIBRAS_FILES}`,
  `style-src 'unsafe-inline' ${VLIBRAS} ${VLIBRAS_FILES}`,
  `img-src data: blob: ${VLIBRAS} ${VLIBRAS_FILES}`,
  `font-src ${VLIBRAS} ${VLIBRAS_FILES}`,
  `connect-src blob: data: ${VLIBRAS} https://*.vlibras.gov.br ${VLIBRAS_FILES}`,
  `frame-src ${VLIBRAS}`,
  "worker-src blob:",
].join("; ");

/**
 * Brazil's translator, alone in a page of its own. It's put in a frame with no origin, so it reads nothing of
 * ours: not the page, its cookies or who's signed in. Its visit counter is refused by the rules above. It
 * greets whoever opens it first, and ours are played over that greeting, which ends it.
 */
const VLIBRAS_PAGE = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="${VLIBRAS_RULES}">
<style>html, body { margin: 0; background: transparent; } #vlibras-access-wrapper { display: none; }</style>
<body>
<script>
  const tell = (news) => parent.postMessage(news, "*");
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  let words = "";
  let isReady = false;
  const sign = () => isReady && words && window.vlibras.translateAndPlay(words).catch(() => tell("failed"));

  // It asks whoever opens it whether it may measure them. For a student the answer is no, and nobody is asked.
  const kept = { "@vlibras-consent": JSON.stringify({ state: { status: "declined" }, version: 1 }) };
  Object.defineProperty(window, "localStorage", {
    value: {
      getItem: (name) => kept[name] ?? null,
      removeItem: (name) => delete kept[name],
      setItem: (name, value) => (kept[name] = value),
    },
  });

  addEventListener("message", ({ data, source }) => {
    if (source === parent && typeof data === "string") {
      words = data;
      window.vlibras?.setOpen(true);
      sign();
    }
  });

  const start = async () => {
    new window.VLibras.Widget("${VLIBRAS}/app");
    while (!window.VLibrasWidget.open) await wait(50);
    window.VLibrasWidget.open();
    while (!window.vlibras) await wait(50);

    const patience = window.vlibras.isPlayingWelcome ? 1200 : 60;
    for (let tries = 0; tries < patience && window.vlibras.status !== "playing"; tries += 1) await wait(50);

    isReady = true;
    tell("signing");
    sign();

    let wasOpen = true;
    setInterval(() => {
      const isOpen = window.vlibras.isOpen !== false;
      if (wasOpen && !isOpen) tell("closed");
      wasOpen = isOpen;
    }, 200);
  };

  const script = document.createElement("script");
  script.src = "${VLIBRAS}/app/vlibras-plugin.js";
  script.onload = start;
  script.onerror = () => tell("failed");
  document.head.append(script);
</script>`;

export const TRANSLATOR_PAGES: Record<Signing["translator"], string> = { vlibras: VLIBRAS_PAGE };
