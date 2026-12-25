type Place = { headers: Record<string, string>; pathname: string; url: string };

/**
 * Sends a file from the browser straight to our storage, at the place our server opens for its name.
 * Answers where it's kept, or null when it isn't.
 */
export async function sendToStorage({
  file,
  openPlace,
}: {
  file: File;
  openPlace: (fileName: string) => Promise<Place | null>;
}): Promise<string | null> {
  const place = await openPlace(file.name);

  if (!place) {
    return null;
  }

  const stored = await fetch(place.url, { body: file, headers: place.headers, method: "PUT" });
  return stored.ok ? place.pathname : null;
}
