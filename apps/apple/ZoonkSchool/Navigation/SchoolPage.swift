import SwiftUI

/// A screen somebody can open, with what it needs to be drawn. Each part of the app declares its own
/// beside its screens, and `SchoolRouter` is the only way from one to another.
protocol SchoolPage: Hashable {
  associatedtype Screen: View

  /// Takes the whole window until it's done or closed, such as a lesson or a class's attendance.
  var isTask: Bool { get }
  /// The first segment of the web's path for it.
  var failureScreen: FailureScreen { get }
  @MainActor @ViewBuilder var screen: Screen { get }
}

extension SchoolPage {
  var isTask: Bool { false }
}

/// Any part's page, told from another by what it holds.
struct AnySchoolPage: Hashable, Identifiable {
  let id: AnyHashable
  let screen: AnyView

  @MainActor
  init(_ page: some SchoolPage) {
    id = AnyHashable(page)
    screen = AnyView(page.screen.failureScreen(page.failureScreen))
  }

  static func == (one: Self, other: Self) -> Bool { one.id == other.id }
  func hash(into hasher: inout Hasher) { hasher.combine(id) }
}
