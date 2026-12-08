import { languageName } from "@/lib/comparisons/labels";
import { html } from "./html";
import { type PackedPage, packPage } from "./packed-page";

type Clip = { audio: Uint8Array; source: string };
export type Listening = { clips: Clip[]; language: string; text: string };

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Turns each clip's base64 into a playable file in the browser; the frame refuses `data:` audio. */
function listenClient() {
  for (const player of document.querySelectorAll<HTMLAudioElement>("audio[data-clip]")) {
    const bytes = Uint8Array.from(
      atob(player.dataset.clip ?? ""),
      (character) => character.codePointAt(0) ?? 0,
    );

    player.src = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
  }
}

function shuffled<T>(items: T[]): T[] {
  return items
    .map((item) => ({ item, order: Math.random() }))
    .toSorted((left, right) => left.order - right.order)
    .map(({ item }) => item);
}

function listeningView(listening: Listening) {
  const clips = shuffled(listening.clips);

  return html`<section class="listen">
    <p class="eyebrow">${languageName(listening.language)}</p>
    <h2>${listening.text}</h2>
    ${clips.map(
      (clip, index) =>
        html`<div class="clip">
          <span class="badge">${LETTERS[index] ?? String(index + 1)}</span
          ><audio
            controls
            preload="metadata"
            data-clip="${Buffer.from(clip.audio).toString("base64")}"
          ></audio>
        </div>`,
    )}
    <details>
      <summary>Which is which</summary>
      <ul>
        ${clips.map((clip, index) => html`<li>${LETTERS[index] ?? String(index + 1)}: ${clip.source}</li>`)}
      </ul>
    </details>
  </section>`;
}

/** Clips of the same text side by side, in a new order per text, named only in a fold at the end. */
export function buildListenPage({
  build,
  listenings,
}: {
  build: string;
  listenings: Listening[];
}): PackedPage {
  return packPage({
    body: html`<main class="read">
      <p class="eyebrow">Listen</p>
      <p class="lede">
        Each text read by several voices, in a random order. Open “Which is which” once you've
        listened.
      </p>
      ${listenings.map((listening) => listeningView(listening))}
    </main>`.markup,
    build,
    script: `(${listenClient.toString()})();`,
    title: "Listen",
  });
}
