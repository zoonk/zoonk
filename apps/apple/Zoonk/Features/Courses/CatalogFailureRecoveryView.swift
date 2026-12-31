import SwiftUI

enum CatalogFailureContext {
  case catalog
  case chapter
  case course
  case lesson
}

struct CatalogFailureRecoveryView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(SessionStore.self) private var session

  let context: CatalogFailureContext
  let failure: APIError
  let retry: @MainActor () async -> Void

  var body: some View {
    if failure == .notFound, session.account != nil {
      NotFoundView()
    } else {
      recovery
    }
  }

  @ViewBuilder
  private var recovery: some View {
    if failure == .notFound {
      StateMessage {
        label
      } description: {
        description
      }
      .bottomBar {
        // Retrying can't bring back deleted content, so leave the stale page instead.
        Button(action: dismiss.callAsFunction) {
          Text(
            "Go back",
            tableName: "Courses",
            comment: "Leaves a course or chapter page whose content no longer exists.")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
      .lonePage()
    } else {
      // The catalog's list fails under a page that stays, with its goal box and categories.
      PageLoadFailure(inBar: context != .catalog) {
        label
      } description: {
        description
      } retry: {
        await retry()
      }
      .frame(minHeight: context == .catalog ? 360 : nil)
    }
  }

  private var label: some View {
    Label {
      title
    } icon: {
      Image(systemName: failure == .network ? "wifi.exclamationmark" : "exclamationmark.triangle")
    }
  }

  @ViewBuilder
  private var title: some View {
    if failure == .network {
      Text(
        "You’re offline",
        tableName: "Courses",
        comment: "Title when catalog content cannot load because the device is offline.")
    } else {
      unavailableTitle
    }
  }

  @ViewBuilder
  private var unavailableTitle: some View {
    switch context {
    case .catalog:
      Text(
        "Courses are unavailable",
        tableName: "Courses",
        comment: "Title when the public course catalog cannot be loaded.")
    case .course:
      if failure == .notFound {
        Text(
          "Course not found",
          tableName: "Courses",
          comment: "Title when a course cannot be found.")
      } else {
        Text(
          "Course unavailable",
          tableName: "Courses",
          comment: "Title when a course cannot be loaded.")
      }
    case .chapter:
      if failure == .notFound {
        Text(
          "Chapter not found",
          tableName: "Courses",
          comment: "Title when a chapter cannot be found.")
      } else {
        Text(
          "Chapter unavailable",
          tableName: "Courses",
          comment: "Title when a chapter cannot be loaded.")
      }
    case .lesson:
      if failure == .notFound {
        Text(
          "Lesson not found",
          tableName: "Courses",
          comment: "Title when a lesson cannot be found.")
      } else {
        Text(
          "Lesson unavailable",
          tableName: "Courses",
          comment: "Title when a lesson cannot be loaded.")
      }
    }
  }

  @ViewBuilder
  private var description: some View {
    if failure == .network {
      Text(
        "Check your connection and try again.",
        tableName: "Courses",
        comment: "Recovery guidance for an offline catalog request.")
    } else if failure == .notFound {
      Text(
        "This content may have moved or is no longer available.",
        tableName: "Courses",
        comment: "Guidance when a course or chapter cannot be found.")
    } else {
      Text(
        "Please try again in a moment.",
        tableName: "Courses",
        comment: "Recovery guidance when catalog content is temporarily unavailable.")
    }
  }
}
