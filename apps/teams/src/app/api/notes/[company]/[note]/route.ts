import { readNotePhoto } from "@zoonk/core/teams/notes/read-note-photo";

/** A photo of how somebody does it, for them and whoever they sent it to. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/notes/[company]/[note]">,
) {
  const { company, note: noteId } = await params;
  const photo = await readNotePhoto({ company, noteId });

  return photo
    ? new Response(new Uint8Array(photo.bytes), {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "Content-Type": photo.contentType,
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
