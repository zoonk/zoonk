import SwiftUI

enum AppTab: Hashable {
  case today
  case plan
  case buddy
  case search
  case mistakes
  case savedLessons
  case completedLessons
  case certificates
  case exam
  case mockExam
  case speaking
  case mindMaps
  case statistics
  /// A statistics page of its own, from the sidebar's Stats group.
  case stats(StatsSection)
  /// The buddy's glasses and the challenges won, last in the Stats group as on main.
  case collection

  /// The sidebar's Study group, in its order. Certificates and the statistics overview aren't in
  /// the sidebar: the account menu, the belt mark and search open them.
  static let study: [AppTab] = [
    .mistakes, .mindMaps, .mockExam, .exam, .speaking, .savedLessons, .completedLessons,
  ]

  /// The sidebar's Stats group, in main's order, the collection after the statistics.
  static let stats: [AppTab] = [
    .stats(.level), .stats(.energy), .stats(.activity), .stats(.score), .stats(.patterns),
    .collection,
  ]

  static let sidebarPlaces = study + stats

  /// The Study tabs the learner's goal has. Saved lessons stays while it shows: removing the last
  /// save there takes the place away once the learner leaves, as main's sidebar does.
  static func listedStudy(for places: LearnerPlaces?, showing selected: AppTab) -> [AppTab] {
    study.filter { tab in
      switch tab {
      case .exam, .mockExam: places?.exam == true
      case .speaking: places?.speaking == true
      case .mindMaps: places?.mindMaps == true
      case .savedLessons: places?.savedLessons == true || selected == .savedLessons
      case .completedLessons: places?.completedLessons == true
      case .certificates: places?.certificates == true
      default: true
      }
    }
  }

  var studyRoute: AppRoute? {
    switch self {
    case .mistakes: .mistakes
    case .savedLessons: .savedLessons
    case .completedLessons: .completedLessons
    case .certificates: .certificates
    case .exam: .exam()
    case .mockExam: .mockChooser
    case .speaking: .speaking
    case .mindMaps: .mindMaps()
    case .statistics: .statistics()
    case .stats(let section): .statistics(section: section)
    case .collection: .collection
    case .today, .plan, .buddy, .search: nil
    }
  }

  var title: LocalizedStringResource {
    switch self {
    case .today:
      LocalizedStringResource(
        "Today", table: "Navigation", comment: "Tab for the learner's day of lessons and reviews")
    case .plan:
      LocalizedStringResource(
        "Plan", table: "Navigation", comment: "Tab for the learner's plan toward their goal")
    case .buddy: BuddyKind.zuName
    case .search:
      LocalizedStringResource(
        "Search", table: "Navigation", comment: "Tab for searching the plan and the catalog")
    case .mistakes:
      LocalizedStringResource(
        "Mistakes notebook", table: "Navigation",
        comment: "Study place listing the questions the learner got wrong")
    case .savedLessons:
      LocalizedStringResource(
        "Saved lessons", table: "Navigation")
    case .completedLessons:
      LocalizedStringResource(
        "Completed lessons", table: "Navigation",
        comment: "Study place listing the lessons the learner finished, to do them again")
    case .certificates:
      LocalizedStringResource(
        "Certificates", table: "Navigation",
        comment: "Study place listing the learner's certificates")
    case .exam:
      LocalizedStringResource(
        "Your exam", table: "Navigation",
        comment: "Study place for the learner's exam and mock exams")
    case .speaking:
      LocalizedStringResource(
        "Speaking", table: "Navigation",
        comment: "Study place for speaking practice in the language the learner studies")
    case .mindMaps:
      LocalizedStringResource(
        "Mind maps", table: "Navigation", comment: "Study place with a mind map for each chapter")
    case .mockExam:
      LocalizedStringResource(
        "Mock exam", table: "Navigation",
        comment: "Study place that opens the choice of a mock exam to take")
    case .statistics:
      LocalizedStringResource(
        "Statistics", table: "Navigation", comment: "Study place with the learner's statistics")
    case .stats(let section):
      section.title
    case .collection: CollectionCopy.title
    }
  }

  var systemImage: String {
    switch self {
    case .today: "sun.max"
    case .plan: "map"
    case .buddy: "face.smiling"
    case .search: "magnifyingglass"
    case .mistakes: "square.and.pencil"
    case .savedLessons: "bookmark"
    case .completedLessons: "clock.arrow.circlepath"
    case .certificates: "rosette"
    case .exam: "graduationcap"
    case .speaking: "mic"
    case .mindMaps: "point.3.connected.trianglepath.dotted"
    case .mockExam: "timer"
    case .statistics: "chart.bar"
    case .stats(.level): "medal"
    case .stats(.energy): "bolt"
    case .stats(.patterns): "calendar"
    case .stats(.score): "chart.line.uptrend.xyaxis"
    case .stats(.activity): "chart.bar"
    case .collection: "eyeglasses"
    }
  }
}

extension TabBarPlacement {
  /// iPhone Duo's vertical bar reports itself as `.bottomBar` even open, and has no room for them
  /// either; there the pages that lead to them link them.
  var listsStudyPlaces: Bool {
    self != .bottomBar
  }
}
