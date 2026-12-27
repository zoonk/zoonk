import { type PacketOutput, type SealedPacket } from "@/lib/comparisons/schemas";
import { caseView } from "./case-view";
import { html } from "./html";
import { type PackedPage, packPage } from "./packed-page";
import { type ClientData, clientScript } from "./page-client";

export type BuiltPage = PackedPage & { cases: number };

/** Pictures can be large; text never comes near this, so a text comparison is one page. */
const PAGE_BYTES = 4_000_000;

function pageBody({
  images,
  packets,
  pageLabel,
  taskId,
}: {
  images: Map<string, string>;
  packets: SealedPacket[];
  pageLabel: string;
  taskId: string;
}): string {
  const pairs = packets.flatMap((packet) => packet.packet.pairs);

  return html`<main class="read">
    <p class="eyebrow">${pageLabel}</p>
    <p class="lede">
      ${
        pairs.every((pair) => pair.B === null)
          ? "Each case has one answer. Read it and flag anything wrong with it."
          : "A and B are two answers to the same case, in a new order each time. Pick the one that serves the learner better."
      }
    </p>
    <nav class="dots">
      ${pairs.map((_, index) => html`<button type="button" data-go="${index}">${index + 1}</button>`)}<button
        type="button"
        data-go="result"
      >
        Result
      </button>
    </nav>
    ${pairs.map((pair, index) => caseView({ images, index, pair, taskId, total: pairs.length }))}
    <section class="result" hidden>
      <h2>Your result</h2>
      <ol class="summary"></ol>
      <p>Copy this and paste it into the thread. The names show once it's recorded.</p>
      <textarea class="answer" readonly rows="4"></textarea
      ><button type="button" class="copy primary">Copy result</button>
    </section>
  </main>`.markup;
}

function buildPage({
  images,
  packets,
  pageLabel,
  taskId,
}: {
  images: Map<string, string>;
  packets: SealedPacket[];
  pageLabel: string;
  taskId: string;
}): BuiltPage {
  const data: ClientData = {
    cases: packets.flatMap((packet) =>
      packet.packet.pairs.map((pair) => ({
        audit: pair.B === null,
        packet: packet.id,
        pair: pair.pairId,
      })),
    ),
    criteria: packets[0]?.packet.criteria.map(({ id, label }) => ({ id, label })) ?? [],
  };

  return {
    cases: data.cases.length,
    ...packPage({
      body: pageBody({ images, packets, pageLabel, taskId }),
      script: clientScript(data),
      title: "Blind read",
    }),
  };
}

function outputBytes(output: PacketOutput | null, images: Map<string, string>): number {
  if (output === null) {
    return 0;
  }

  return typeof output === "string" ? output.length : (images.get(output.image)?.length ?? 0);
}

function packetBytes(packet: SealedPacket, images: Map<string, string>): number {
  return packet.packet.pairs.reduce(
    (total, pair) => total + outputBytes(pair.A, images) + outputBytes(pair.B, images),
    0,
  );
}

/** Whole cases in order, a new page whenever the next one would pass the page's size. */
function groupPackets(packets: SealedPacket[], images: Map<string, string>): SealedPacket[][] {
  const groups: { bytes: number; packets: SealedPacket[] }[] = [];

  for (const packet of packets) {
    const bytes = packetBytes(packet, images);
    const last = groups.at(-1);

    if (last && last.bytes + bytes <= PAGE_BYTES) {
      last.packets.push(packet);
      last.bytes += bytes;
    } else {
      groups.push({ bytes, packets: [packet] });
    }
  }

  return groups.map((group) => group.packets);
}

/**
 * The owner's blind read as pages: each a tiny HTML shell plus a PNG that carries the page, and a
 * portable single file with the PNG inside. Nothing names a model, the comparison or a side.
 */
export function buildReadPages({
  images,
  packets,
  taskId,
}: {
  images: Map<string, string>;
  packets: SealedPacket[];
  taskId: string;
}): BuiltPage[] {
  const groups = groupPackets(packets, images);

  return groups.map((group, index) =>
    buildPage({
      images,
      packets: group,
      pageLabel:
        groups.length > 1 ? `Blind read · page ${index + 1} of ${groups.length}` : "Blind read",
      taskId,
    }),
  );
}
