/**
 * A square in the drawing's own `em`. As a class, a size used once would be in the stylesheet every
 * page waits for.
 */
export function emSquare(size: number): React.CSSProperties {
  return { height: `${size}em`, width: `${size}em` };
}
