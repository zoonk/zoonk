import SwiftUI

/// Main's `LessonList`, split by the learner's plan: the plan's lessons, then the ones it leaves
/// out folded under them.
struct LessonListParts: Equatable {
  enum Title: Equatable {
    /// Every lesson is in the plan, or there's no plan.
    case lessons
    case inYourPlan
    /// The plan holds none of them.
    case notInYourPlan
  }

  let title: Title
  let listed: [GoalChapter.Lesson]
  let leftOut: [GoalChapter.Lesson]

  init(_ lessons: [GoalChapter.Lesson]) {
    let shown = Set(lessons.planLessons.map(\.id))

    listed = lessons.filter { shown.contains($0.id) }
    leftOut = lessons.filter { !shown.contains($0.id) }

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
    leftOut.contains { $0.state == .done }
  }
}

/// A unit's or chapter's lessons. The fold's open state is the page's, kept above its split so
/// folding iPhone Duo doesn't close it; nil until the learner turns it, so it follows the lessons.
struct LessonListSection: View {
  @Environment(AppRouter.self) private var router

  let lessons: [GoalChapter.Lesson]
  /// What closes the lessons' blocks on the plan's path, each after the lessons it closes.
  var closers: [GoalChapter.Closer] = []
  /// Whether the next lesson stands out as the learner's place, as on main.
  var upNext = true
  @Binding var showsLeftOut: Bool?
  let change: ChapterLessonChange?
  let goalId: String?
  let chapterId: String
  let changing: VisitRequest<Bool>
  var unit = false

  @State private var leftOutNest = UUID()

  var body: some View {
    let parts = LessonListParts(lessons)

    Section {
      rows(parts.listed, upNext: upNext, closers: closers, endsList: !parts.leftOut.isEmpty)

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
        .layoutNest(leftOutNest)
      }
      if let change, let goalId {
        LessonPlanAction(
          change: change, goalId: goalId, chapterId: chapterId, changing: changing, unit: unit)
      }
    } header: {
      // Main's: under the chapter's meter, a list of only the plan's lessons needs no title, so
      // it's read aloud only.
      if parts.title == .lessons {
        Color.clear
          .frame(height: 0)
          .accessibilityElement()
          .accessibilityLabel(title(parts.title))
          .accessibilityAddTraits(.isHeader)
          .containerValue(\.spokenHeadingOnly, true)
      } else {
        SectionTitle(title(parts.title))
      }
    }
  }

  private func rows(
    _ rows: [GoalChapter.Lesson], upNext: Bool, closers: [GoalChapter.Closer] = [],
    endsList: Bool = false, startsUnderLabel: Bool = false
  ) -> some View {
    ForEach(rows) { lesson in
      lessonRow(
        lesson, in: rows, upNext: upNext, endsList: endsList, startsUnderLabel: startsUnderLabel)

      ForEach(
        Array(closers.filter { $0.afterLessonId == lesson.lessonId }.enumerated()), id: \.offset
      ) { _, closer in
        PathCloserRow(kind: closer.kind, state: closer.state)
      }
    }
  }

  private func lessonRow(
    _ lesson: GoalChapter.Lesson, in rows: [GoalChapter.Lesson], upNext: Bool, endsList: Bool,
    startsUnderLabel: Bool
  ) -> some View {
    let isNext = upNext && lesson.state == .next

    return Button {
      router.open(.lesson(lessonId: lesson.lessonId))
    } label: {
      LessonRow(lesson: lesson, isNext: isNext)
    }
    .currentRow(isNext)
    .modifier(
      RowSeparators(hidden: [
        endsList && lesson.id == rows.last?.id ? .bottom : [],
        startsUnderLabel && lesson.id == rows.first?.id ? .top : [],
      ]))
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

/// Main's lesson list row: what it settles in a narrow goal's question under its title.
struct LessonRow: View {
  let lesson: GoalChapter.Lesson
  let isNext: Bool

  var body: some View {
    ListRow(
      Text(lesson.title)
        .foregroundStyle(lesson.state == .done ? .mutedForeground : Color(.foreground)),
      description: lesson.goalConnection.map { Text($0) }
    ) {
      StatusMark(status: status)
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(state)
    .disclosureChevron()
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
      Text("Done", tableName: "Plan", comment: "[completion-status] Spoken state of a lesson done")
    } else if isNext {
      Text("Up next", tableName: "Plan", comment: "Spoken state of the next lesson")
    } else {
      Text("Coming up", tableName: "Plan", comment: "Spoken state of a later lesson")
    }
  }
}

private struct LessonPlanAction: View {
  @Environment(GoalContentStore.self) private var store
  let change: ChapterLessonChange
  let goalId: String
  let chapterId: String
  let changing: VisitRequest<Bool>
  let unit: Bool

  private var placement: Text {
    if change.kind == .undo {
      return Text("Added to your plan", tableName: "Plan")
    }
    if change.placement == .plan {
      return Text("At the end of your plan", tableName: "Plan")
    }
    return unit
      ? Text("At the end of this unit", tableName: "Plan")
      : Text("At the end of this chapter", tableName: "Plan")
  }

  var body: some View {
    LabeledContent {
      BusyButton(isBusy: changing.isRunning, icon: change.kind == .undo ? .undo : .addLessons) {
        changing.run { [store, goalId, chapterId, change] in
          switch await store.changeLessons(
            goalId: goalId, chapterId: chapterId, quote: change.quote)
          {
          case .done(let applied): return applied
          case .failed: return false
          case .obsolete: return nil
          }
        }
      } label: {
        if change.kind == .undo {
          Text("Undo", tableName: "Plan", comment: "Undoes the latest plan change")
        } else {
          Text("Add to plan", tableName: "Plan")
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        Text(
          "+\(change.count) lessons", tableName: "Plan",
          comment: "Lessons a change adds to the learner's plan, as a signed count."
        )
        .typeStyle(.rowTitle)
        placement.typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
    }
    if changing.outcome == false {
      SuggestionSaveError()
    }
  }
}
