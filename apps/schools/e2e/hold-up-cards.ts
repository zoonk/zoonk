import { type Page } from "@playwright/test";
import { type Answer, CARD_ANSWERS, drawCard } from "@zoonk/paper-scan/draw-card";

/** The room in place of the camera: a card for each number, with the side that says its answer up. */
export async function holdUpCards(page: Page, answers: readonly Answer[]) {
  const cards = answers.map((answer, index) => {
    const { cut, shapes } = drawCard({ number: index + 1, side: 100 });
    const marks = shapes.flatMap((shape) => (shape.kind === "fill" ? [shape.path] : []));
    return { cut, marks, turns: CARD_ANSWERS.indexOf(answer) };
  });

  await page.addInitScript((held) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const context = canvas.getContext("2d");

    setInterval(() => {
      if (context) {
        context.fillStyle = "#777";
        context.fillRect(0, 0, canvas.width, canvas.height);

        held.forEach(({ cut, marks, turns }, index) => {
          context.save();
          context.translate(220 + index * 380, 360);
          context.rotate((-turns * Math.PI) / 2);
          context.scale(2.4, 2.4);
          context.translate(-50, -50);
          context.fillStyle = "white";
          // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- A canvas fills a shape.
          context.fill(new Path2D(cut));
          context.fillStyle = "black";
          // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- The same.
          marks.forEach((mark) => context.fill(new Path2D(mark)));
          context.restore();
        });
      }
    }, 100);

    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream();
  }, cards);
}
