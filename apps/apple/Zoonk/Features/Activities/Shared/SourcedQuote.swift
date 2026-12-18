import SwiftUI

/// Main's `SourcedQuote`: a sentence the lesson quotes as it stands, with where it comes from and
/// what it decides.
struct SourcedQuote: View {
  let text: String
  var source: String?
  var limit: String?

  private var note: String? {
    let parts = [source, limit].compactMap { $0?.isEmpty == false ? $0 : nil }
    return parts.isEmpty ? nil : parts.joined(separator: " · ")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      LessonRichText(text)
        .padding(.leading, 12)
        .overlay(alignment: .leading) { Rectangle().fill(.border).frame(width: 2) }

      if let note {
        Text(verbatim: note)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  static func spoken(text: String, source: String?, limit: String?) -> String {
    ([LessonRichText.spoken(text)] + [source, limit].compactMap { $0 }).joinedSentences()
  }
}
