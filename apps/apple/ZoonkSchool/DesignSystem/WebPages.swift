import SwiftUI

/// A page of the web's that the app opens in the browser, in the app's language.
enum WebAddress {
  static func account(_ path: String) -> URL { page(path, at: "https://www.zoonk.com") }

  static func school(_ path: String, query: KeyValuePairs<String, String> = [:]) -> URL {
    let page = page(path, at: "https://schools.zoonk.com")
    return query.isEmpty
      ? page : page.appending(queryItems: query.map { URLQueryItem(name: $0.key, value: $0.value) })
  }

  private static func page(_ path: String, at site: String) -> URL {
    let language = Locale.appLanguage.language.languageCode?.identifier ?? "en"
    return URL(string: site)!.appending(path: language == "en" ? path : "\(language)/\(path)")
  }
}

struct OutsideMark: View {
  var body: some View { Image(systemName: "arrow.up.right.square") }
}

extension View {
  /// A row that opens somewhere, and whether that's the browser.
  @ViewBuilder func disclosure(isOnWeb: Bool, isBusy: Bool = false) -> some View {
    if isOnWeb {
      HStack(spacing: 12) {
        self
        OutsideMark()
          .typeStyle(.smallButton)
          .foregroundStyle(.faint)
          .accessibilityHidden(true)
      }
      .contentShape(.rect)
    } else {
      disclosureChevron(isBusy: isBusy)
    }
  }

  /// A button that leaves for the browser is said to be a link, as a real one is.
  func saidAsLink(_ isLink: Bool) -> some View {
    accessibilityAddTraits(isLink ? .isLink : [])
      .accessibilityRemoveTraits(isLink ? .isButton : [])
  }
}

/// A button that leaves for the browser.
struct WebPageButton: View {
  let words: Text
  let page: URL

  var body: some View {
    Link(destination: page) {
      Label {
        words
      } icon: {
        OutsideMark()
      }
      .labelStyle(.trailingIcon)
    }
  }
}

/// A row that leaves for the browser.
struct WebPageRow: View {
  let words: Text
  let symbol: String
  var detail: String?
  var detailStyle = TypeStyle.data
  let page: URL

  var body: some View {
    Link(destination: page) {
      ListRow(words) {
        RowSymbol(symbol)
      } trailing: {
        HStack(spacing: 8) {
          if let detail { DayDetail(words: detail, style: detailStyle) }
          OutsideMark().foregroundStyle(.mutedForeground)
        }
      }
    }
    .foregroundStyle(.primary)
  }
}
