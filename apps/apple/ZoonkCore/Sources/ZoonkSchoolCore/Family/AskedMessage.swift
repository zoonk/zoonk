/// What a family's page does with a message by its kind, a word a build must accept without knowing.
public enum AskedMessage {
  /// Asks for an answer, or came from the school itself, so it's read and answered in full.
  private static let asks: Set<String> = [
    "absence", "choice", "file", "meeting", "report", "signature", "year", "yesNo",
  ]
  /// Shown the same way, with nothing to write back under it.
  private static let onlyRead: Set<String> = ["meeting", "report", "year"]
  /// Takes words back. What only tells something, or books a time, has its own way to answer.
  private static let takesWords: Set<String> = [
    "absence", "choice", "file", "readingAloud", "signature", "tells", "yesNo",
  ]

  public static func asks(_ kind: String) -> Bool { asks.contains(kind) }
  /// Its answers have a place to write of their own, so its talk has none.
  public static func hasOwnField(_ kind: String) -> Bool {
    asks.contains(kind) && !onlyRead.contains(kind)
  }
  public static func takesWords(_ kind: String) -> Bool { takesWords.contains(kind) }
  /// It only says that something is there to read.
  public static func opensTheirPage(_ kind: String) -> Bool { kind == "report" || kind == "year" }

  /// Kinds whose title only says which child it's about, so the sender's own words are what's asked.
  private static let asksInItsWords: Set<String> = [
    "choice", "file", "signature", "tells", "yesNo",
  ]
  /// Longer words are read under a short title, and shorter ones are the question itself.
  private static let mostAsTitle = 110

  /// What's asked, large, and what's left to read under it, as the web's `splitQuestion`.
  public static func split(kind: String, title: String, words: String) -> (
    question: String, more: String
  ) {
    asksInItsWords.contains(kind) && !words.isEmpty && words.count <= mostAsTitle
      ? (words, "") : (title, words)
  }
}
