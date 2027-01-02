import SwiftUI

extension View {
  /// Words in whatever language they were written, starting on that language's own side whichever
  /// the screen's is, and read by VoiceOver in it.
  func writtenIn(_ language: String) -> some View {
    multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .wordedIn(language)
  }

  /// The same for words that keep their own width, such as a button's.
  func wordedIn(_ language: String) -> some View {
    environment(
      \.layoutDirection, isWrittenFromTheRight(language) ? .rightToLeft : .leftToRight
    )
    .environment(\.locale, Locale(identifier: language))
    .typesettingLanguage(.init(identifier: language))
  }
}
