/**
 * A picture presses nothing, so a server action only has to be there: the screens that call one are drawn from
 * the app's own components, whole, without the server code behind it.
 *
 * @param {string} source
 */
export default function stillActions(source) {
  return [...source.matchAll(/^export (?:async function|const) (?<name>\w+)/gmu)]
    .map(({ groups }) => `export async function ${groups?.name}() { return null; }`)
    .join("\n");
}
