import JavaScriptCore

public enum WordCount {
  /// Core's `countWords`: text without spaces (Japanese, Chinese, Thai) counts the words a
  /// dictionary finds.
  public static func count(_ text: String) -> Int {
    text.split(whereSeparator: \.isWhitespace).reduce(0) { total, piece in
      let piece = String(piece)

      guard
        piece.contains(
          /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/
        )
      else {
        return total + (piece.contains(/[\p{L}\p{N}]/) ? 1 : 0)
      }

      return total + Int(countSegments.call(withArguments: [piece]).toInt32())
    }
  }

  /// Foundation's dictionary finds more words than the server's, so a text it calls long enough can
  /// be refused; JavaScript's segmenter is the one the server counts with. It joins what a hyphen or
  /// an apostrophe links, as core does. JavaScriptCore locks each call, so any thread may count.
  nonisolated(unsafe) private static let countSegments: JSValue = JSContext().evaluateScript(
    """
    (() => {
      const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
      const connector = /[-'’‐‑‒–]$/u;

      return (text) => {
        let words = 0;
        let previous = "";

        for (const { isWordLike, segment } of segmenter.segment(text)) {
          if (isWordLike && !(words > 0 && connector.test(previous))) {
            words += 1;
          }

          previous = segment;
        }

        return words;
      };
    })()
    """)
}
