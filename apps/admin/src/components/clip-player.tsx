/** A recording staff listen to: the browser's own player, loaded only when they press play. */
export function ClipPlayer({ url }: { url: string }) {
  return (
    <audio className="w-full max-w-md" controls preload="none" src={url}>
      <track kind="captions" />
    </audio>
  );
}
