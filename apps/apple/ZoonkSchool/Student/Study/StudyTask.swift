import SwiftUI

/// The frame of what a student does over the whole window: its title, the way out, the raised hand
/// and, where something signs their lessons, its menu.
struct StudyTask<Content: View>: View {
  @Environment(\.dismiss) private var dismiss
  @State private var answerOptions: [LessonAnswerOption] = []

  var title: String?
  /// What VoiceOver calls it, when the title alone doesn't say.
  var titleName: String?
  var titleStyle = TypeStyle.rowTitle
  var signing: SigningChoice?
  @ViewBuilder let content: Content

  var body: some View {
    NavigationStack {
      content
        .background(Color(.background).ignoresSafeArea())
        .taskTitle(
          title.map {
            Text(withSigns: $0).accessibilityLabel(Text(verbatim: titleName ?? $0))
          }, name: Text(withSigns: titleName ?? title ?? ""), style: titleStyle,
          reservesActions: true
        )
        .onPreferenceChange(LessonAnswerOptionKey.self) { answerOptions = $0 }
        .taskClose {
          Button {
            dismiss()
          } label: {
            Label {
              Text(
                "Close", tableName: "Study",
                comment: "Leaves a task for the page under it.")
            } icon: {
              Image(systemName: "xmark")
            }
          }
          .leavesOnEscape()
        }
        .signButton(signing)
        .taskAction { RaisedHand() }
        .taskOptions(
          isShown: signing?.offer != nil || !answerOptions.isEmpty,
          label: Text("Screen options", tableName: "Player")
        ) {
          LessonAnswerOptionItems(options: answerOptions)
          if let signing { SigningItem(choice: signing) }
        }
    }
    // A question and its answers go side by side on a phone on its side.
    .measuresWindow()
  }
}

/// What stands where a task would be while it isn't here: on its way, not reached, or not theirs.
struct StudyNotRead<Value: Equatable & Sendable>: View {
  let read: Resource<Value>
  /// One answer for what isn't there and what isn't this student's.
  let gone: () -> LocalizedStringResource

  init(
    read: Resource<Value>,
    gone: @escaping () -> LocalizedStringResource = {
      LocalizedStringResource("Page not found", table: "Study")
    }
  ) {
    self.read = read
    self.gone = gone
  }

  var body: some View {
    Group {
      switch read.state {
      case .failed(.notFound):
        StudyStop(title: gone(), symbol: "exclamationmark.circle")
      case .failed(let error):
        StudyTask {
          PageNotRead(error: error) { await read.refresh() }
        }
      case .idle, .loading, .loaded, .empty:
        StudyTask { PageLoading() }
      }
    }
    .loads(read, refreshable: false)
  }
}

/// One line where the work would be, and the way on.
struct StudyStop<Action: View>: View {
  let title: LocalizedStringResource
  let symbol: String
  var line: LocalizedStringResource?
  @ViewBuilder let action: Action

  var body: some View {
    StudyTask {
      GateScreen(title: Text(title), symbol: symbol) { line.map { Text($0) } }
        .lonePage()
        .bottomBar { action }
    }
  }
}

extension StudyStop where Action == ToToday {
  init(title: LocalizedStringResource, symbol: String, line: LocalizedStringResource? = nil) {
    self.init(title: title, symbol: symbol, line: line) { ToToday() }
  }
}

/// Leaves what's on the screen for the day.
struct ToToday: View {
  @Environment(SchoolRouter.self) private var router

  var isHeard = false

  var body: some View {
    Button {
      router.open(.today)
    } label: {
      StudyLabel(words: Text(SchoolPlace.today.title), mark: "house", isHeard: isHeard)
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }
}
