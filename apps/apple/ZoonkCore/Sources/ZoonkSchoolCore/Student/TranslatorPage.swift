import Foundation

/// A country's translator into its sign language, which is somebody else's program.
public enum TranslatorPage {
  /// The page it's in: a frame with no origin, so it can't read who's signed in or anything else of
  /// the app. It gets words and says how it's going, by the name in `handler`.
  public static func around(_ translator: String, handler: String) -> String {
    // A string of JSON is one of JavaScript, and its slashes are escaped, so nothing in it ends the
    // script it's in.
    let page = String(decoding: (try? JSONEncoder().encode(translator)) ?? Data(), as: UTF8.self)

    return """
      <!doctype html>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width">
      <style>
        html, body, iframe { margin: 0; border: 0; width: 100%; height: 100%; background: transparent; color-scheme: light; }
      </style>
      <iframe referrerpolicy="no-referrer" sandbox="allow-scripts"></iframe>
      <script>
        const frame = document.querySelector("iframe");
        const tell = (news) => webkit.messageHandlers.\(handler).postMessage(String(news));
        addEventListener("message", ({ data, source }) => {
          if (source === frame.contentWindow) tell(data);
        });
        frame.addEventListener("load", () => tell("loaded"));
        window.sign = (words) => frame.contentWindow.postMessage(words, "*");
        frame.srcdoc = \(page);
      </script>
      """
  }

  /// Brazil's, letter for letter the web's `VLIBRAS_PAGE`. Its own rules name the only addresses it
  /// reaches.
  public static let vlibras = try! String(
    contentsOf: Bundle.module.url(forResource: "vlibras", withExtension: "html")!, encoding: .utf8)
}
