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

  nonisolated static func code(_ text: String) -> AttributedString {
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
        "\(runtimeName) didn’t load. Check your connection and try again.",
        table: "ActivitiesCode"),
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

extension ToolInBar.Action {
  /// Run as the screen's main action, where the learner's thumb is. A run that didn't happen
  /// through no fault of the program's is tried again.
  static func run(isBusy: Bool, isDisabled: Bool = false, retries: Bool) -> Self {
    retries
      ? .init(
        title: LocalizedStringResource("Try again", table: "ActivitiesCode"), isBusy: isBusy,
        isDisabled: isDisabled)
      : .init(
        title: LocalizedStringResource("Run", table: "ActivitiesCode"), plays: true,
        isBusy: isBusy, isDisabled: isDisabled)
  }
}

/// Run inside an explanation, whose main action is Continue.
struct SandboxRunButton: View {
  let hasRun: Bool
  let isRunning: Bool
  let retries: Bool
  let run: () -> Void
  let retry: () -> Void

  var body: some View {
    BusyButton(isBusy: isRunning, icon: retries ? .retry : .play, action: retries ? retry : run) {
      if retries {
        Text("Try again", tableName: "ActivitiesCode")
      } else if hasRun {
        Text("Run again", tableName: "ActivitiesCode")
      } else {
        Text("Run", tableName: "ActivitiesCode")
      }
    }
    .buttonStyle(.outline)
    .buttonSizing(.flexible)
    .controlSize(.large)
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
/// a regex's symbols or a table's columns. A checked answer keeps only their room.
struct CodeSnippetBar: View {
  let snippets: [SnippetKey]
  let label: Text
  var isEnabled = true
  let insert: (SnippetKey) -> Void

  var body: some View {
    FlowLayout(spacing: 8) {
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
    .disabled(!isEnabled)
    .opacity(isEnabled ? 1 : 0)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
    .accessibilityHidden(!isEnabled)
  }
}

private struct SnippetKeyStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)

    return configuration.label
      .foregroundStyle(Color(.foreground))
      .padding(.horizontal, 12)
      .frame(minWidth: 44, minHeight: 44)
      .background(configuration.isPressed ? Color(.secondary) : Color.boxBackground, in: shape)
      .overlay { shape.strokeBorder(Color(.border)) }
      .contentShape(.rect)
  }
}
