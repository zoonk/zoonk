import SwiftUI

/// What's ready, as the bar's main action.
struct WaitReady {
  var note: LocalizedStringResource?
  let label: Text
  let action: () -> Void
}

/// Shows the work's steps behind a wait's strip.
struct WaitSteps {
  let show: () -> Void
}

extension EnvironmentValues {
  /// Nil where the strip has no steps to show.
  @Entry var showWaitSteps: WaitSteps?
}

/// Main's `WaitLessons`, one screen for every wait: the strip over "Try a lesson" and its rows, so
/// there's a real lesson to play meanwhile. Where none can be played, the column holds the wait's
/// own progress. A press on the strip shows the work's steps in a sheet.
struct WaitScreen<Strip: View, Progress: View, Extra: View>: View {
  /// What the learner waits for, over the lessons' title, where no other title on the screen says it.
  var subject: String?
  /// The goal waited for: its own course isn't one of the lessons to try.
  var except: WaitingGoal?
  let tried: TriedLesson
  /// False where lesson 1 is all there is to show: the wait's own progress has the column.
  var showsLessons = true
  /// Names the steps' sheet.
  let stepsTitle: Text
  var ready: WaitReady?
  var extraNote: BarNote?
  @ViewBuilder let strip: () -> Strip
  /// The wait's own progress: its heading, its steps.
  @ViewBuilder let progress: () -> Progress
  /// More of the screen's own actions, under the main one in the bar.
  @ViewBuilder var extra: () -> Extra

  @Environment(SampleLessonsStore.self) private var sampleLessons
  @State private var showsSteps = false

  var body: some View {
    let lessons = sampleLessons.lessons(except: except)

    ZoonkList {
      if lessons.isEmpty || !showsLessons {
        progress()
      } else {
        Section {
          strip()
            .environment(\.showWaitSteps, WaitSteps { showsSteps = true })
        }
        .listRowSeparator(.hidden)

        Section {
          SampleLessonRows(lessons: lessons, tried: tried)
        } header: {
          WaitLessonsTitle(subject: subject)
        }
      }
    }
    .bottomBar(note: note) {
      if let ready {
        VStack(spacing: 12) {
          Button(action: ready.action) {
            ready.label
          }
          .buttonStyle(.mainAction)
          .buttonSizing(.flexible)
          .keyboardShortcut(.defaultAction)

          extra()
        }
      } else if Extra.self != EmptyView.self {
        extra()
      }
    }
    .environment(\.barHoldsMainAction, ready != nil)
    .sheet(isPresented: $showsSteps) {
      DetailsSheet(title: stepsTitle) {
        progress()
      }
      .zoonkSheet()
    }
    .loadsSampleLessons()
  }

  private var note: BarNote? {
    guard let ready else { return extraNote }
    return ready.note.map { BarNote($0, tone: .status) }
  }
}

/// The lessons' title, with what the learner waits for over it when the screen says it nowhere else.
struct WaitLessonsTitle: View {
  var subject: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let subject {
        Chip(Text(verbatim: subject))
      }

      Text(TryLessonWords.title)
        .typeStyle(.pageTitle)
        .foregroundStyle(Color(.foreground))
        .accessibilityAddTraits(.isHeader)
    }
    .textCase(nil)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Main's `WaitHeading`: the progress's title as the page's.
struct WaitHeading: View {
  let title: Text
  var description: Text?
  /// Main's `WaitHeading buddy`: a wait that stopped is a moment of its own.
  var buddy: BuddyExpression?

  var body: some View {
    StepHeader(title: title, description: description, buddy: buddy)
  }
}

extension WaitScreen where Extra == EmptyView {
  init(
    subject: String? = nil,
    except: WaitingGoal? = nil,
    tried: TriedLesson,
    showsLessons: Bool = true,
    stepsTitle: Text,
    ready: WaitReady? = nil,
    extraNote: BarNote? = nil,
    @ViewBuilder strip: @escaping () -> Strip,
    @ViewBuilder progress: @escaping () -> Progress
  ) {
    self.init(
      subject: subject, except: except, tried: tried, showsLessons: showsLessons,
      stepsTitle: stepsTitle, ready: ready,
      extraNote: extraNote, strip: strip, progress: progress, extra: { EmptyView() })
  }
}
