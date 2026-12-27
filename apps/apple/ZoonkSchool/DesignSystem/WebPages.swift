import SwiftUI

/// A page of the web's that the app opens in the browser, in the app's language.
enum WebAddress {
  static func account(_ path: String) -> URL { page(path, at: "https://www.zoonk.com") }
  static func school(_ path: String) -> URL { page(path, at: "https://schools.zoonk.com") }

  private static func page(_ path: String, at site: String) -> URL {
    let language = Locale.appLanguage.language.languageCode?.identifier ?? "en"
    return URL(string: site)!.appending(path: language == "en" ? path : "\(language)/\(path)")
  }
}

private struct OutsideMark: View {
  var body: some View { Image(systemName: "arrow.up.right.square") }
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
