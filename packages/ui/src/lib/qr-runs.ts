import encodeQR from "qr";

/** The smallest quiet zone `qr` allows. Whoever draws one leaves the white around it, so it's cut off. */
const BORDER = 1;

type QrRun = { length: number; start: number; y: number };

function addModule({ dark, runs, x, y }: { dark: boolean; runs: QrRun[]; x: number; y: number }) {
  const last = runs.at(-1);

  if (!dark) {
    return runs;
  }

  if (last && last.y === y && last.start + last.length === x) {
    return [...runs.slice(0, -1), { ...last, length: last.length + 1 }];
  }

  return [...runs, { length: 1, start: x, y }];
}

/** How many modules a side has, and each row's dark ones as runs. */
export function getQrCode(url: string): { modules: number; runs: QrRun[] } {
  const matrix = encodeQR(url, "raw", { border: BORDER, ecc: "medium" });

  return {
    modules: matrix.length - BORDER * 2,
    runs: matrix
      .slice(BORDER, -BORDER)
      .flatMap((row, y) =>
        row
          .slice(BORDER, -BORDER)
          .reduce<QrRun[]>((runs, dark, x) => addModule({ dark, runs, x, y }), []),
      ),
  };
}
