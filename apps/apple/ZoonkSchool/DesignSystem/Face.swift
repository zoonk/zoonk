import SwiftUI

/// A person as their initials, which keep to their circle at any text size. Their name is always
/// beside it, so VoiceOver hears nothing.
struct Face: View {
  let initials: String
  let color: Color
  let fill: Color
  @ScaledMetric private var size: Double

  init(
    initials: String, size: Double = 32, color: Color = Color(.foreground), fill: Color = .muted
  ) {
    self.initials = initials
    self.color = color
    self.fill = fill
    _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  var body: some View {
    Text(verbatim: initials)
      .typeStyle(TypeStyle(size: size * 0.36, relativeTo: .body, weight: .semibold))
      // The circle already grows with the text, so its letters only follow it.
      .dynamicTypeSize(.large)
      .foregroundStyle(color)
      .frame(width: size, height: size)
      .background(fill, in: .circle)
      .accessibilityHidden(true)
  }

  /// The first letters of a person's first and last names.
  static func initials(of name: String) -> String {
    let words = name.split(whereSeparator: \.isWhitespace)
    return [words.first, words.dropFirst().last].compactMap { $0?.first.map(String.init) }
      .joined().uppercased()
  }
}
