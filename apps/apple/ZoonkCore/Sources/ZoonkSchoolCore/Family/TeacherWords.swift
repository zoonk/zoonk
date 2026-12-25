/// What a teacher wrote of one subject, in the language it's in now.
public struct TeacherWords: Hashable, Sendable {
  /// A comment as it was put in the reader's language.
  public struct Translated: Hashable, Sendable {
    public let original: String
    public let subjectKey: String
    public let words: String

    public init(original: String, subjectKey: String, words: String) {
      self.original = original
      self.subjectKey = subjectKey
      self.words = words
    }
  }

  public let words: String
  public let language: String

  /// In the reader's language only while it's still the same comment: one the teacher changed since
  /// is read as they wrote it. Nil when they wrote nothing.
  public init?(
    comment: String?, writtenIn school: String, subjectKey: String, translated: [Translated],
    into reader: String?
  ) {
    guard let comment else { return nil }

    if let reader,
      let line = translated.first(where: { $0.subjectKey == subjectKey && $0.original == comment })
    {
      words = line.words
      language = reader
    } else {
      words = comment
      language = school
    }
  }
}
