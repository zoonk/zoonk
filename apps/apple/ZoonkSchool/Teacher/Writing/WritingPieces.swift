import SwiftUI

extension [String] {
  /// "Ana, Bo and Cy", as its reader writes one.
  var asList: String { formatted(.list(type: .and).locale(.appLanguage)) }
}

/// A question over the few answers it has.
struct ChipChoices<Chips: View>: View {
  let title: Text
  @ViewBuilder let chips: Chips

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      title
        .typeStyle(.rowTitle)
        .accessibilityAddTraits(.isHeader)
      FlowLayout(spacing: 8) { chips }
    }
  }
}

/// One line about a message, with its mark.
struct FactLine<Words: View>: View {
  let symbol: String
  var color = Color.mutedForeground
  @ViewBuilder let words: Words

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: symbol)
        .foregroundStyle(color)
        .accessibilityHidden(true)
      words
    }
  }
}

struct LanguagesFact: View {
  let languages: [String]

  var body: some View {
    FactLine(symbol: "translate") {
      Text(verbatim: languages.map(Locale.appLanguage.languageName).asList)
    }
  }
}
