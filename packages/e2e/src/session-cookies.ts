/** The cookies an answer sets, as Playwright adds them. */
export function readSetCookies(headers: Headers, baseURL: string | undefined) {
  return headers.getSetCookie().map((entry) => {
    const [pair = ""] = entry.split(";");
    const index = pair.indexOf("=");
    const [name, value] = [pair.slice(0, index), pair.slice(index + 1)];
    return { httpOnly: entry.includes("HttpOnly"), name, url: baseURL ?? "", value };
  });
}
