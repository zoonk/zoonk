import SwiftUI

/// Shares a catalog page's address on the web. A page without one has no button.
struct CatalogShareItem: ToolbarContent {
  let title: String
  let url: URL?

  var body: some ToolbarContent {
    if let url {
      ToolbarItem(placement: .topBarTrailing) {
        ShareLink(item: url, subject: Text(verbatim: title))
      }
    }
  }
}

extension Course {
  /// Main's page for the course, or for a chapter or a lesson in it; nil for a learner's private
  /// course, which has none.
  func shareURL(chapterSlug: String? = nil, lessonSlug: String? = nil) -> URL? {
    guard let organization else { return nil }

    let path =
      ["b", organization.slug, "c", slug]
      + (chapterSlug.map { ["ch", $0] } ?? [])
      + (lessonSlug.map { ["l", $0] } ?? [])

    return URL(string: "https://www.zoonk.com")?.appending(path: path.joined(separator: "/"))
  }
}
