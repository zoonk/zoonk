import { page } from "vitest/browser";

export async function atViewport(
  size: { height: number; width: number },
  play: () => Promise<void>,
) {
  const { innerHeight, innerWidth } = globalThis;
  await page.viewport(size.width, size.height);

  try {
    await play();
  } finally {
    await page.viewport(innerWidth, innerHeight);
  }
}
