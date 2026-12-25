import Foundation

extension LessonRichText {
  /// What VoiceOver says for it, for a label or an announcement: "Matched 1 over 2 with 0.5.".
  static func spoken(_ text: String) -> String {
    typeset(text).said
  }
}
