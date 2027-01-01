import SwiftUI

enum AppTab: Hashable {
  case learn
  case practice
  case buddy
  case search
  case mistakes
  case lessons
  case exam
  case mockExam
  case speaking
  case mindMaps
  case brands
  case statistics
  /// A statistics page of its own, from the sidebar's Statistics group.
  case stats(StatsSection)

  static let practicePlaces: [AppTab] = [
    .mistakes, .mindMaps, .mockExam, .exam, .speaking, .lessons,
  ]

  /// The tab bar opens the first page of the Statistics group.
  static let stats: [AppTab] = [
    .statistics, .stats(.level), .stats(.energy), .stats(.activity), .stats(.score),
    .stats(.patterns),
  ]

  static let sidebarPlaces = practicePlaces + stats

  /// The Practice tabs the learner's goal has. Your lessons stays while it shows: removing the last
  /// save there takes the place away once the learner leaves, as main's sidebar does.
  static func listedPractice(for places: LearnerPlaces?, showing selected: AppTab) -> [AppTab] {
    practicePlaces.filter { tab in
      switch tab {
      case .exam, .mockExam: places?.exam == true
      case .speaking: places?.speaking == true
      case .mindMaps: places?.mindMaps ?? true
      case .lessons: places?.lessons == true || selected == .lessons
      default: true
      }
    }
  }

  var studyRoute: AppRoute? {
    switch self {
    case .mistakes: .mistakes
    case .lessons: .lessons()
    case .exam: .exam()
    case .mockExam: .mockChooser
    case .speaking: .speaking
    case .mindMaps: .mindMaps()
    case .brands: .brands
    case .statistics: .statistics()
    case .stats(let section): .statistics(section: section)
    case .learn, .practice, .buddy, .search: nil
    }
  }

  var title: LocalizedStringResource {
    switch self {
    case .learn:
      LocalizedStringResource(
        "Learn", table: "Navigation", comment: "Tab with the next lesson and current stage")
    case .practice:
      LocalizedStringResource(
        "Practice", table: "Navigation", comment: "[noun] Tab of things the learner can practice")
    case .buddy: BuddyKind.zuName
    case .search:
      LocalizedStringResource(
        "Search", table: "Navigation", comment: "Tab for searching the plan and the catalog")
    case .mistakes:
      LocalizedStringResource(
        "Mistakes notebook", table: "Navigation",
        comment: "Study place listing the questions the learner got wrong")
    case .lessons:
      LocalizedStringResource(
        "Your lessons", table: "Navigation",
        comment: "Study place listing the lessons the learner finished or saved, to do them again")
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
    case .brands:
      LocalizedStringResource(
        "Brands", table: "Navigation",
        comment: "Study place with the brands the learner follows, and more to follow")
    case .mockExam:
      LocalizedStringResource(
        "Mock exam", table: "Navigation",
        comment: "Study place that opens the choice of a mock exam to take")
    case .statistics:
      LocalizedStringResource(
        "Statistics", table: "Navigation", comment: "Study place with the learner's statistics")
    case .stats(let section):
      section.title
    }
  }

  var systemImage: String {
    switch self {
    case .learn: "point.topleft.down.to.point.bottomright.curvepath"
    case .practice: "dumbbell"
    case .buddy: "face.smiling"
    case .search: "magnifyingglass"
    case .mistakes: "square.and.pencil"
    case .lessons: "clock.arrow.circlepath"
    case .exam: "graduationcap"
    case .speaking: "mic"
    case .mindMaps: ActionIcon.mindMap.rawValue
    case .brands: "storefront"
    case .mockExam: "timer"
    case .statistics: "chart.bar"
    case .stats(.level): "brain"
    case .stats(.energy): "battery.75percent"
    case .stats(.patterns): "chart.xyaxis.line"
    case .stats(.score): "target"
    case .stats(.activity): "calendar.badge.checkmark"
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
