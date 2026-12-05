import SwiftUI

/// Whether a code activity's runtime is ready: Pyodide downloads before the first Python run.
enum CodeRuntimeStatus {
  case loading, ready, failed
}

/// Main's `RunFailure`: why a run stopped or didn't happen, after the ⊗ mark. `error` is the
/// learner's program (its error, its loop, its length); `neutral` is ours (the connection, our
/// servers, a runtime that didn't load), so it isn't drawn as their mistake. The words are ours;
/// only the program's or compiler's own text takes the code's font (`RunFailure.code`).
struct RunFailure: View {
  enum Tone {
    case error, neutral
  }

  let message: AttributedString
  let tone: Tone

  init(_ message: AttributedString, tone: Tone) {
    self.message = message
    self.tone = tone
  }

  init(_ message: LocalizedStringResource, tone: Tone) {
    self.init(AttributedString(localized: message), tone: tone)
  }

  static func code(_ text: String) -> AttributedString {
    var code = AttributedString(text)
    code.font = TypeStyle.code.attributeFont
    return code
  }

  var body: some View {
    Label {
      Text(message)
    } icon: {
      Image(systemName: "xmark.circle")
    }
    .typeStyle(.body)
    .foregroundStyle(tone == .error ? Color.destructiveText : .mutedForeground)
  }
}

/// Why a run didn't happen, as the one ⊗ row under Run, with the run's other notes.
struct RunProblem {
  let message: LocalizedStringResource
  let tone: RunFailure.Tone

  static func runtimeFailed(_ runtimeName: String) -> RunProblem {
    RunProblem(
      message: LocalizedStringResource(
        "\(runtimeName) didn't load. Check your connection and try again.",
        table: "ActivitiesCode", comment: "A code runtime (Python) failed to download"),
      tone: .neutral)
  }
}

extension RunProblem: View {
  var body: some View {
    RunFailure(message, tone: tone)
      .announcesAlert(String(localized: message))
  }
}

extension CodeRunPhase {
  /// A run on this device waits only for its runtime to load.
  static func onDevice(_ runtime: CodeRuntimeStatus) -> CodeRunPhase {
    runtime == .loading ? .starting : .running
  }

  /// What a run is doing, shown where its result will appear once it has taken a moment, in words
  /// short enough for half a phone's width at any text size.
  var line: String {
    switch self {
    case .starting:
      String(
        localized: "Starting…", table: "ActivitiesCode",
        comment: "In a code exercise's output box while the program is being started.")
    case .compiling:
      String(
        localized: "Compiling…", table: "ActivitiesCode",
        comment: "In a code exercise's output box while the program is being compiled.")
    case .running:
      String(
        localized: "Running…", table: "ActivitiesCode",
        comment: "In a code exercise's output box while the program runs.")
    }
  }

  /// A warm run answers sooner, so its phases never flash.
  static let shownAfter = Duration.milliseconds(400)
}

/// Run stays secondary, so the screen's Check stands out, and comes first, so Start over appearing
/// after it moves nothing. While the runtime loads, Run still works: the run starts as soon as
/// it's ready. What a run does and why one didn't happen read under the bar, where its result
/// appears; a run that didn't happen through no fault of the program's puts Try again in Run's place.
struct CodeRunBar: View {
  let status: CodeRuntimeStatus
  let hasRun: Bool
  /// Exploring, a run can be repeated as it is ("Run again"); a task's run follows an edit.
  let isExploring: Bool
  let isRunning: Bool
  var canRun = true
  let run: () -> Void
  let retry: () -> Void
  /// Checked, Try again stays, disabled, as Run does.
  var canRetry = true
  /// Shown only once there's something to undo.
  var reset: (() -> Void)?
  var canReset = true
  /// A task's way to the working code, which takes Start over's place after a missed check.
  var showsWorkingCode: Binding<Bool>?
  var offersWorkingCode = false
  var shortcut: KeyboardShortcut? = .init(.return, modifiers: .command)

  /// Start over wraps under Run when the row can't hold both, as at the largest text sizes.
  var body: some View {
    FlowLayout(spacing: 8) {
      if status == .failed {
        Button(action: retry) {
          Label {
            Text("Try again", tableName: "ActivitiesCode", comment: "Load a code runtime again")
          } icon: {
            Image(systemName: "arrow.counterclockwise")
          }
        }
        .buttonStyle(.outline)
        .disabled(!canRetry)
      } else {
        runButton
      }

      startOverSlot
    }
    .controlSize(.large)
  }

  /// Start over and the working code's toggle share one room, as tall as the taller of the two, so
  /// the toggle arriving at a missed check moves nothing. Try again keeps it beside it too.
  @ViewBuilder
  private var startOverSlot: some View {
    if reset != nil || offersWorkingCode {
      ZStack(alignment: .topLeading) {
        if let reset {
          Button(action: reset) {
            Label {
              Text("Start over", tableName: "ActivitiesCode")
            } icon: {
              Image(systemName: "arrow.counterclockwise")
            }
          }
          .buttonStyle(.outline)
          .disabled(isRunning || !canReset || offersWorkingCode)
          .opacity(offersWorkingCode ? 0 : 1)
          .accessibilityHidden(offersWorkingCode)
        }

        if let showsWorkingCode {
          WorkingCodeToggle(showsWorkingCode: showsWorkingCode)
            .disabled(!offersWorkingCode)
            .opacity(offersWorkingCode ? 1 : 0)
            .accessibilityHidden(!offersWorkingCode)
        }
      }
    }
  }

  private var runButton: some View {
    BusyButton(isBusy: isRunning, icon: .play, action: run) {
      if isExploring && hasRun {
        Text("Run again", tableName: "ActivitiesCode", comment: "Run a program or query again")
      } else {
        Text("Run", tableName: "ActivitiesCode", comment: "Run a program or query")
      }
    }
    .buttonStyle(.outline)
    .disabled(!canRun)
    .keyboardShortcut(shortcut)
  }
}

/// Its two labels share one room, so switching between them moves nothing.
private struct WorkingCodeToggle: View {
  @Binding var showsWorkingCode: Bool
  /// The symbol is wider than the others, so it's fitted to the button's icon box, as main's is.
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    Button {
      showsWorkingCode.toggle()
    } label: {
      Label {
        ZStack(alignment: .leading) {
          Text("Show working code", tableName: "ActivitiesCode")
            .opacity(showsWorkingCode ? 0 : 1)
            .accessibilityHidden(showsWorkingCode)
          Text("Show your code", tableName: "ActivitiesCode")
            .opacity(showsWorkingCode ? 1 : 0)
            .accessibilityHidden(!showsWorkingCode)
        }
      } icon: {
        Image(systemName: "chevron.left.forwardslash.chevron.right")
          .resizable()
          .scaledToFit()
          .frame(width: ZoonkButtonStyle.iconBox(at: dynamicTypeSize))
      }
    }
    .buttonStyle(.outline)
  }
}

/// Main's `CodeSnippet`: `before` goes in front of the selection and `after` behind it. `name` is
/// what VoiceOver says for a symbol, as "Any digit" for `\d`.
struct SnippetKey: Identifiable {
  let label: String
  let before: String
  var after = ""
  var name: String?

  var id: String { label }

  /// Main's `insertAtCursor`: wraps the selection, or types at the caret (at the end without one),
  /// and puts the caret after what it wrapped.
  func insert(into text: inout String, selection: inout TextSelection?) {
    var range = text.endIndex..<text.endIndex

    if case .selection(let selected) = selection?.indices, selected.upperBound <= text.endIndex {
      range = selected
    }

    let selected = String(text[range])
    let caret =
      text.distance(from: text.startIndex, to: range.lowerBound) + before.count
      + selected.count
    text.replaceSubrange(range, with: before + selected + after)
    selection = TextSelection(insertionPoint: text.index(text.startIndex, offsetBy: caret))
  }
}

/// Main's `ActivitySnippetBar`: keys under a code field for what a phone keyboard hides, such as
/// a regex's symbols or a table's columns. A checked answer keeps them, disabled.
struct CodeSnippetBar: View {
  let snippets: [SnippetKey]
  let label: Text
  var isEnabled = true
  let insert: (SnippetKey) -> Void

  var body: some View {
    HorizontalScroll {
      HStack(spacing: 8) {
        ForEach(snippets) { snippet in
          Button {
            insert(snippet)
          } label: {
            Text(verbatim: snippet.label)
              .typeStyle(.code)
          }
          .buttonStyle(SnippetKeyStyle())
          .accessibilityLabel(
            Text(
              verbatim: snippet.name.flatMap {
                $0 == snippet.label ? nil : "\(snippet.label), \($0)"
              }
                ?? snippet.label))
        }
      }
    }
    .disabled(!isEnabled)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}

/// Main's snippet key: a `secondary` fill, as tall as a touch target.
private struct SnippetKeyStyle: ButtonStyle {
  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .foregroundStyle(Color(.foreground))
      .padding(.horizontal, 12)
      .frame(minWidth: 44, minHeight: 44)
      .background(
        Color(.secondary).opacity(configuration.isPressed ? 0.8 : 1),
        in: .rect(cornerRadius: Radius.lg, style: .continuous)
      )
      .contentShape(.rect)
      .opacity(isEnabled ? 1 : 0.5)
  }
}
