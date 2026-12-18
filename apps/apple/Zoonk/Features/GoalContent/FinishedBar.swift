import SwiftUI

struct LessonListHeader: View {
  let title: String
  let lessons: [GoalChapter.Lesson]
  let place: String?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 4) {
        PageHeader(title)
        if !lessons.isEmpty {
          // Main's meter keeps 12pt of its own over it.
          LessonsMeter(lessons: lessons, place: place)
            .padding(.top, 12)
        } else if let place {
          Text(verbatim: place)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }
      }
      .listRowSeparator(.hidden)
      .listBlock()
    }
  }
}

/// Main's `LessonsMeter`: a chapter's or a unit's lessons as a cell each, the place it holds on the
/// left and its minutes on the right. Once every lesson is done the place turns to a check.
struct LessonsMeter: View {
  let lessons: [GoalChapter.Lesson]
  let place: String?

  var body: some View {
    let counted = lessons.planLessons
    let done = counted.filter { $0.state == .done }.count
    let minutes = counted.reduce(0) { $0 + $1.minutes }
    let finished = lessons.everyLessonDone

    VStack(alignment: .leading, spacing: 8) {
      DaySegments(
        segments: counted.map { lesson in
          switch lesson.state {
          case .done: .done
          case .next: .current
          case .upcoming: .ahead
          }
        })

      // Side by side while both fit whole, else one over the other, so neither breaks mid-phrase.
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          placeLine(finished: finished)
          Spacer(minLength: 0)
          minutesLine(minutes)
        }

        VStack(alignment: .leading, spacing: 4) {
          placeLine(finished: finished)
          minutesLine(minutes)
        }
      }
      .typeStyle(.data)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "\(done) of \(counted.count) lessons done", tableName: "Plan",
        comment: "Spoken for a chapter's or a unit's lessons meter")
    )
    .accessibilityValue(
      Text(
        verbatim: [
          place, minutes > 0 ? planDurationText(minutes: Double(minutes)) : nil,
        ].compactMap(\.self).joinedFacts())
    )
    .layoutBlock(.graphic)
  }

  @ViewBuilder
  private func placeLine(finished: Bool) -> some View {
    if place != nil || finished {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        if finished {
          Image(systemName: "checkmark")
            .fontWeight(.semibold)
            .accessibilityHidden(true)
        }

        if let place {
          Text(verbatim: place)
        }
      }
      .foregroundStyle(finished ? Color.success : .mutedForeground)
    }
  }

  @ViewBuilder
  private func minutesLine(_ minutes: Int) -> some View {
    if minutes > 0 {
      Text(verbatim: planDurationText(minutes: Double(minutes)))
        .foregroundStyle(.mutedForeground)
    }
  }
}

extension [GoalChapter.Lesson] {
  /// Main's `getPlanLessons`: the lessons the plan counts here, or all of them when it counts none.
  var planLessons: [GoalChapter.Lesson] {
    let planned = filter { $0.plan != .notPlanned }
    return planned.isEmpty ? self : planned
  }

  /// Every lesson the plan counts here is done.
  var everyLessonDone: Bool {
    let counted = planLessons
    return !counted.isEmpty && counted.allSatisfy { $0.state == .done }
  }
}

enum PracticeEnd {
  case opened(AppRoute)
  /// `isFailure`: the practice didn't start, rather than there being nothing to practice.
  case note(String, isFailure: Bool)
}

extension VisitRequest<PracticeEnd> {
  /// Main's `usePracticeRun`: practice on a chapter or a unit, opened where it starts, else a note
  /// that says why it didn't.
  func practice(
    areaId: String, goalId: String, store: GoalContentStore, router: AppRouter,
    nothingToPractice: String
  ) {
    run {
      switch await store.practice(goalId: goalId, areaId: areaId) {
      case .done(.opened(let route)):
        return PracticeEnd.opened(route)
      case .done(.nothingToPractice):
        return PracticeEnd.note(nothingToPractice, isFailure: false)
      case .failed:
        return PracticeEnd.note(
          String(
            localized: "That didn’t work. Try again in a moment.", table: "Plan",
            comment: "Says the practice didn't start"), isFailure: true)
      case .obsolete:
        return nil
      }
    } then: { ended in
      if case .opened(let route) = ended {
        router.open(route)
      }
    }
  }

  var note: BarNote? {
    if case .note(let note, let isFailure) = outcome {
      BarNote(note, reports: isFailure ? .line : nil)
    } else {
      nil
    }
  }
}

/// Main's `FinishedBar`: a finished chapter's or unit's way on, the plan's next one as the main
/// action with practice beside it. At the plan's last one, practice is the main action.
struct FinishedBarActions: View {
  /// The bar is drawn apart from the page, so the page opens the next one.
  let next: (label: Text, open: () -> Void)?
  let isPracticing: Bool
  let practice: () -> Void

  var body: some View {
    if let next {
      BusyButton(isBusy: isPracticing, action: practice) {
        practiceLabel
      }
      .buttonStyle(.outline)

      Button(action: next.open) {
        next.label
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else {
      BusyButton(isBusy: isPracticing, action: practice) {
        practiceLabel
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private var practiceLabel: Text {
    Text(
      LocalizedStringResource(
        "startChapterPractice", defaultValue: "Practice", table: "Plan",
        comment: "[action] Starts practice on a finished chapter or unit"))
  }
}
