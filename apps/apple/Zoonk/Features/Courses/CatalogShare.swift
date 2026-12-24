import SwiftUI

/// Shares a catalog page's address on the web. A page without one has no button.
struct CatalogShareItem: ToolbarContent {
  let title: String
  let url: URL?

  var body: some ToolbarContent {
    if let url {
      ToolbarItem(placement: .topBarTrailing) {
        ShareLink(item: url, subject: Text(verbatim: title), preview: SharePreview(link: title))
      }
    }
  }
}

extension CourseDetail {
  /// Main's page for the course; nil for a learner's private course, which has none.
  var shareURL: URL? {
    course.organization.flatMap {
      URL(string: "https://www.zoonk.com")?.appending(path: "b/\($0.slug)/c/\(course.slug)")
    }
  }

  func shareURL(chapterID: String) -> URL? {
    chapters.first { $0.id == chapterID }.flatMap { shareURL?.appending(path: "ch/\($0.slug)") }
  }
}
