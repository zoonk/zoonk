import SwiftUI

/// What a button says, or for a child who doesn't read yet its mark, whose name VoiceOver still
/// hears.
struct StudyLabel: View {
  let words: Text
  let mark: String
  let isHeard: Bool

  var body: some View {
    if isHeard {
      Image(systemName: mark).fontWeight(.semibold).accessibilityLabel(words)
    } else {
      words
    }
  }
}
