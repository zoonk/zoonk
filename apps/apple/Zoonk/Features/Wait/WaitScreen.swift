import SwiftUI

/// What's ready, as the bar's main action.
struct WaitReady {
  var note: LocalizedStringResource?
  let label: Text
  let action: () -> Void
}

struct WaitSteps {
  let show: () -> Void
}

extension EnvironmentValues {
  /// Nil where the strip has no steps to show.
  @Entry var showWaitSteps: WaitSteps?
}

/// Main's `WaitLessons`, one screen for every wait: what it waits for leads (the goal's name and the
/// strip), and the lessons to try sit under it as a side offer, titled as on every other screen, so
/// there's a real lesson to play meanwhile. Where none can be played, the column holds the wait's
/// own progress. A press on the strip shows the work's steps in a sheet.
struct WaitScreen<Strip: View, Progress: View, Extra: View>: View {
  /// The goal's name as the page's title, on a page no other title names it on.
  var subject: String?
  /// A goal's wait shows the goal's own lessons to try, which leave its course out.
  let tried: TriedLesson
  /// False where lesson 1 is all there is to show: the wait's own progress has the column.
  var showsLessons = true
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
    let lessons = sampleLessons.shown(goalID: tried.goalID)

    ZoonkList {
      if lessons.isEmpty || !showsLessons {
        progress()
      } else {
        if let subject {
          WaitTitle(subject: subject)
        }

        Section {
          strip()
            .environment(\.showWaitSteps, WaitSteps { showsSteps = true })
        }
        .listRowSeparator(.hidden)

        SampleLessonsSection(tried: tried)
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
    .loadsSampleLessons(goalID: tried.goalID)
  }

  private var note: BarNote? {
    guard let ready else { return extraNote }
    return ready.note.map { BarNote($0, tone: .status) }
  }
}

/// Main's `WaitLessons` heading: the goal's name, the page's title over the strip.
struct WaitTitle: View {
  let subject: String

  var body: some View {
    Section {
      PageHeader(subject)
    }
    .sectionSpacing(0)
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
    tried: TriedLesson,
    showsLessons: Bool = true,
    stepsTitle: Text,
    ready: WaitReady? = nil,
    extraNote: BarNote? = nil,
    @ViewBuilder strip: @escaping () -> Strip,
    @ViewBuilder progress: @escaping () -> Progress
  ) {
    self.init(
      subject: subject, tried: tried, showsLessons: showsLessons,
      stepsTitle: stepsTitle, ready: ready,
      extraNote: extraNote, strip: strip, progress: progress, extra: { EmptyView() })
  }
}
