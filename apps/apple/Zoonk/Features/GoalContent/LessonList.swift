import SwiftUI

/// The lessons a unit's or chapter's list counts done of, as main's `getPlanLessons`: the ones the
/// learner's plan holds (set aside included), or all of them when it holds none.
func planLessons(_ lessons: [GoalChapter.Lesson]) -> [GoalChapter.Lesson] {
  let planned = lessons.filter { $0.plan != .notPlanned }
  return planned.isEmpty ? lessons : planned
}

/// Main's `LessonList`, split by the learner's plan: the plan's lessons, then the ones it leaves
/// out folded under them, each keeping its number in the chapter.
struct LessonListParts: Equatable {
  struct Numbered: Equatable, Identifiable {
    let lesson: GoalChapter.Lesson
    let number: Int

    var id: String { lesson.id }
  }

  enum Title: Equatable {
    /// Every lesson is in the plan, or there's no plan.
    case lessons
    case inYourPlan
    /// The plan holds none of them.
    case notInYourPlan
  }

  let title: Title
  let listed: [Numbered]
  let leftOut: [Numbered]
  let done: Int
  let total: Int

  init(_ lessons: [GoalChapter.Lesson]) {
    let numbered = lessons.enumerated().map { Numbered(lesson: $1, number: $0 + 1) }
    let shown = Set(planLessons(lessons).map(\.id))

    listed = numbered.filter { shown.contains($0.id) }
    leftOut = numbered.filter { !shown.contains($0.id) }
    done = listed.filter { $0.lesson.state == .done }.count
    total = listed.count

    title =
      if !lessons.contains(where: { $0.plan == .notPlanned }) {
        .lessons
      } else if lessons.contains(where: { $0.plan != .notPlanned }) {
        .inYourPlan
      } else {
        .notInYourPlan
      }
  }

  /// The fold starts open once the learner finished a lesson in it.
  var opensLeftOut: Bool {
    leftOut.contains { $0.lesson.state == .done }
  }
}

/// A unit's or chapter's lessons. The fold's open state is the page's, kept above its split so
/// folding iPhone Duo doesn't close it; nil until the learner turns it, so it follows the lessons.
struct LessonListSection: View {
  @Environment(AppRouter.self) private var router

  let lessons: [GoalChapter.Lesson]
  /// Whether the next lesson stands out as the learner's place, as on main.
  var upNext = true
  @Binding var showsLeftOut: Bool?

  var body: some View {
    let parts = LessonListParts(lessons)

    Section {
      rows(parts.listed, upNext: upNext, endsList: !parts.leftOut.isEmpty)

      if !parts.leftOut.isEmpty {
        DisclosureGroup(
          isExpanded: Binding(
            get: { showsLeftOut ?? parts.opensLeftOut }, set: { showsLeftOut = $0 })
        ) {
          rows(parts.leftOut, upNext: false, startsUnderLabel: true)
        } label: {
          ListRow(Text("Not in your plan", tableName: "Plan")) {
            KindMark(kind: .lesson)
          } trailing: {
            Text(parts.leftOut.count, format: .number)
          }
        }
        .disclosureGroupStyle(.foldUnderLabelStartingList)
        .layoutNest()
      }
    } header: {
      SectionTitle(title(parts.title)) {
        Text(
          "\(parts.done) of \(parts.total)", tableName: "Plan",
          comment: "Lessons done of the chapter's lessons"
        )
        .monospacedDigit()
      }
    }
  }

  private func rows(
    _ rows: [LessonListParts.Numbered], upNext: Bool, endsList: Bool = false,
    startsUnderLabel: Bool = false
  ) -> some View {
    // The chapter's highest number, so both lists' titles start on one edge.
    let highest = lessons.count

    return ForEach(rows) { row in
      let isNext = upNext && row.lesson.state == .next

      Button {
        router.open(.lesson(lessonId: row.lesson.lessonId))
      } label: {
        LessonRow(lesson: row.lesson, number: row.number, highestNumber: highest, isNext: isNext)
      }
      .currentRow(isNext)
      .listRowSeparator(
        endsList && row.id == rows.last?.id ? .hidden : .automatic, edges: .bottom
      )
      .listRowSeparator(
        startsUnderLabel && row.id == rows.first?.id ? .hidden : .automatic, edges: .top)
    }
  }

  private func title(_ title: LessonListParts.Title) -> Text {
    switch title {
    case .lessons:
      Text("Lessons", tableName: "Plan", comment: "Section of a chapter's lessons")
    case .inYourPlan:
      Text("In your plan", tableName: "Plan")
    case .notInYourPlan:
      Text("Not in your plan", tableName: "Plan")
    }
  }
}

/// Main's lesson list row: numbered in the chapter or unit, its minutes at the trailing edge, after
/// "Anytime" for a lesson the plan set aside.
struct LessonRow: View {
  let lesson: GoalChapter.Lesson
  let number: Int
  var highestNumber: Int?
  let isNext: Bool

  var body: some View {
    ListRow(
      Text(lesson.title)
        .foregroundStyle(lesson.state == .done ? .mutedForeground : Color(.foreground)),
      number: number, highestNumber: highestNumber
    ) {
      StatusMark(status: status)
    } trailing: {
      if let trailing {
        Text(verbatim: trailing)
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(state)
    .disclosureChevron()
  }

  private var trailing: String? {
    let anytime =
      lesson.plan == .setAside && lesson.state != .done
      ? String(
        localized: "Anytime", table: "Plan", locale: .appLanguage,
        comment:
          "On a lesson the learner's plan still counts but gave no day: they can study it whenever they like, and Today won't bring it"
      ) : nil
    let duration = lesson.minutes > 0 ? planDurationText(minutes: Double(lesson.minutes)) : nil
    let parts = [anytime, duration].compactMap { $0 }

    return parts.isEmpty ? nil : parts.joined(separator: " · ")
  }

  private var status: StatusMark.Status {
    if lesson.state == .done {
      .done
    } else if isNext {
      .next
    } else {
      .todo
    }
  }

  private var state: Text {
    if lesson.state == .done {
      Text("Done", tableName: "Plan", comment: "Spoken state of a lesson done")
    } else if isNext {
      Text("Up next", tableName: "Plan", comment: "Spoken state of the next lesson")
    } else {
      Text("Coming up", tableName: "Plan", comment: "Spoken state of a later lesson")
    }
  }
}
