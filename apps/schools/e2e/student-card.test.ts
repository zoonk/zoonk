import { expect, test } from "@zoonk/e2e/fixtures";
import encodeQR from "qr";

test("a child who shows a retired card sees how to get in and the camera stops", async ({
  page,
}) => {
  const square = encodeQR("https://schools.zoonk.test/card#retired", "raw");

  await page.addInitScript((rows) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 640;
      const context = canvas.getContext("2d")!;
      const stream = canvas.captureStream();

      const timer = setInterval(() => {
        if (!stream.active) {
          clearInterval(timer);
          document.body.dataset.cameraStopped = "true";
          return;
        }

        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        const side = 12;
        const left = (canvas.width - rows.length * side) / 2;
        const top = (canvas.height - rows.length * side) / 2;
        context.fillStyle = "black";

        rows.forEach((row, y) =>
          row.forEach((black, x) => {
            if (black) {
              context.fillRect(left + x * side, top + y * side, side, side);
            }
          }),
        );
      }, 100);

      return stream;
    };
  }, square);

  await page.goto("/card");

  await expect(page.getByText("Put your hand up. Your teacher will let you in.")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-camera-stopped", "true");
});
