import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

function calendar(year: boolean) {
  const accent = year ? "#126c62" : "#1145e9";

  const rings = Array.from(
    { length: 12 },
    (_, index) =>
      `<circle cx="565" cy="360" r="15" fill="${accent}" transform="rotate(${
        index * 30
      } 565 502)"/>`,
  ).join("");

  const leaves = year
    ? '<rect x="246" y="222" width="528" height="504" rx="98" fill="#69d4be"/><rect x="274" y="200" width="528" height="504" rx="98" fill="#b2f7e8"/>'
    : "";

  const top = year ? "#befff0" : "#346fff";
  const end = year ? "#38d5bf" : "#0b29c7";

  return `<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bg" x2="0.7" y2="1"><stop stop-color="${
    top
  }"/><stop offset="1" stop-color="${
    end
  }"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/><g transform="rotate(-9 556 467) translate(0 54)">${
    leaves
  }<rect x="301" y="177" width="528" height="504" rx="98" fill="#fff"/><path d="M301 310V275Q301 177 399 177H731Q829 177 829 275V310Z" fill="${
    accent
  }"/><path d="M428 142v83m274-83v83" stroke="#12265a" stroke-linecap="round" stroke-width="52"/>${
    year ? rings : ""
  }<path d="M565 420v164m-82-82h164" stroke="${
    accent
  }" stroke-width="58" stroke-linecap="round"/></g></svg>`;
}
export async function savePlus(out: string) {
  const folder = join(out, "apple", "plus");
  await mkdir(folder, { recursive: true });

  await Promise.all(
    ["monthly", "yearly"].map((duration) =>
      sharp(Buffer.from(calendar(duration === "yearly")))
        .removeAlpha()
        .png()
        .toFile(join(folder, `${duration}.png`)),
    ),
  );
}
