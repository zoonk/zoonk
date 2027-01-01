import SwiftUI

/// The places somebody finds without looking for them, in the web's order.
enum SchoolPlace: Hashable, CaseIterable {
  case today, subjects, marks, classes, messages

  /// What this person may open at the school the screens are for: the server's word, never ours.
  static func places(for person: SchoolPerson, at school: SchoolHere?) -> [SchoolPlace] {
    allCases.filter { place in
      switch place {
      case .today: true
      // One who doesn't read yet has only Today, and their subjects under their face.
      case .subjects:
        person.kind == .student && !person.isYoung && school?.hasLessons != false
      // With no lessons there are no subjects to find them in.
      case .marks:
        person.kind == .student && !person.isYoung && school?.hasLessons == false
      // A town's office has its schools on Today, and the classes are each school's.
      case .classes: school?.areas["classes"] != nil && school?.isTown == false
      // A family has them everywhere, and the staff where the school keeps families.
      case .messages:
        person.hasFamily || (school?.keepsRecords == true && school?.areas["messages"] != nil)
      }
    }
  }

  var title: LocalizedStringResource {
    switch self {
    case .today: LocalizedStringResource("Today", table: "Places")
    case .subjects: LocalizedStringResource("Subjects", table: "Places")
    case .marks:
      LocalizedStringResource("My grades", table: "Places", comment: "A student's own marks.")
    case .classes:
      LocalizedStringResource(
        "Classes", table: "Places", comment: "The groups of students a school teaches.")
    case .messages: LocalizedStringResource("Messages", table: "Places")
    }
  }

  var symbol: String {
    switch self {
    case .today: "sun.max"
    case .subjects: "book"
    case .marks: "chart.bar"
    case .classes: "person.3"
    case .messages: "bubble"
    }
  }

  var failureScreen: FailureScreen {
    switch self {
    case .today: .today
    case .subjects: .subjects
    case .marks: .marks
    case .classes: .classes
    case .messages: .messages
    }
  }

  @MainActor @ViewBuilder func root(for person: SchoolPerson) -> some View {
    switch self {
    case .today: TodayScreen(person: person)
    case .subjects: SubjectsScreen()
    case .marks: MyMarksScreen(name: String(localized: title))
    case .classes: ClassesScreen()
    case .messages: MessagesScreen(person: person)
    }
  }
}
