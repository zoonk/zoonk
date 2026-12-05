import NotFound from "../not-found";

/**
 * An address no page answers opens the Admin's own "Nothing here", inside its frame. It draws the
 * screen itself rather than throwing, so a tap on a wrong link still shows at once.
 */
export default function MissingPage() {
  return <NotFound />;
}
