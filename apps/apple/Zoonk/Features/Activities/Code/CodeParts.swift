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

struct CodeRunBar: View {
  @Environment(CodeHints.self) private var hints: CodeHints?
  let status: CodeRuntimeStatus
  let hasRun: Bool
  let isExploring: Bool
  let isRunning: Bool
  var canRun = true
  let run: () -> Void
  let retry: () -> Void
  var canRetry = true
  var reset: (() -> Void)?
  let checked: Bool
  let showsWorkingCode: Binding<Bool>?
  let offersWorkingCode: Bool
  let work: () -> JSONValue
  let complete: (ActivityAnswer) -> Void
  var primary = false
  var limit: HelpLimit?
  var shortcut: KeyboardShortcut? = .init(.return, modifiers: .command)

  var body: some View {
    ZStack {
      HStack(alignment: .top, spacing: 8) {
        EqualButtonRow {
          if let limit, limit.hasWayOn {
            LimitNotice(limit: limit, kind: .runs, actionSize: .large)
          } else {
            runButton
          }
          if let hints, !isExploring {
            CodeHintButton(
              hints: hints, checked: checked, running: isRunning, work: work, complete: complete)
          }
        }
        if showsWorkingCode != nil && limit?.hasWayOn != true {
          Button {
            reset?()
          } label: {
            Label {
              Text("Start over", tableName: "ActivitiesCode")
            } icon: {
              Image(systemName: "arrow.counterclockwise")
            }
            .labelStyle(.iconOnly)
          }
          .buttonStyle(.outline.icon)
          .disabled(isRunning || checked || reset == nil)
        }
      }
      .opacity(offersWorkingCode ? 0 : 1)
      .disabled(offersWorkingCode)
      .accessibilityHidden(offersWorkingCode)

      if let showsWorkingCode {
        WorkingCodeToggle(showsWorkingCode: showsWorkingCode)
          .buttonSizing(.flexible)
          .disabled(!offersWorkingCode)
          .opacity(offersWorkingCode ? 1 : 0)
          .accessibilityHidden(!offersWorkingCode)
      }
    }
    .controlSize(.large)
  }

  @ViewBuilder
  private var runButton: some View {
    if status == .failed {
      BusyButton(isBusy: false, icon: .retry, action: retry) {
        Text("Try again", tableName: "ActivitiesCode")
      }
      .buttonStyle(.outline)
      .disabled(!canRetry)
    } else {
      BusyButton(isBusy: isRunning, icon: .play, action: run) {
        if isExploring && hasRun {
          Text("Run again", tableName: "ActivitiesCode")
        } else {
          Text("Run", tableName: "ActivitiesCode")
        }
      }
      .buttonStyle(primary && !checked ? .mainAction : .outline)
      .disabled(!canRun)
      .keyboardShortcut(shortcut)
    }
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
