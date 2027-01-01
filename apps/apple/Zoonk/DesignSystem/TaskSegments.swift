import SwiftUI

/// Main's `TaskHeaderSegments`: a task's progress under its bar, one segment per screen.
struct TaskSegments: View {
  let segments: [TaskSegment]
  /// The sizes of the task's sections in order (a level test's reading, listening and check), a
  /// wider gap between them; without sizes, one run.
  var groups: [Int] = []
  let label: Text
  var value: Text?

  var body: some View {
    HStack(spacing: spacing) {
      ForEach(Array(segments.enumerated()), id: \.offset) { index, segment in
        if index > 0, groupStarts.contains(index) {
          Color.clear.frame(width: 8 - 2 * spacing, height: 4)
        }

        mark(segment)
          .frame(height: 4)
      }
    }
    .accessibilityElement()
    .accessibilityLabel(label)
    .accessibilityValue(value ?? Text(verbatim: ""))
  }

  private var spacing: CGFloat { segments.count > 40 ? 1 : 3 }

  /// Where each section after the first starts, so a wider gap goes before it.
  private var groupStarts: Set<Int> {
    Set(
      groups.dropLast().reduce(into: [Int]()) { starts, size in
        starts.append((starts.last ?? 0) + size)
      })
  }

  @ViewBuilder
  private func mark(_ segment: TaskSegment) -> some View {
    let shape = RoundedRectangle(cornerRadius: 2, style: .continuous)

    switch segment {
    case .right, .done: shape.fill(.success)
    case .wrong: shape.fill(.destructive)
    case .almost: shape.fill(.warning)
    case .returns: shape.strokeBorder(Color.destructive.opacity(0.6), lineWidth: 1)
    case .current where segments.count == 1:
      shape.strokeBorder(Color.success.opacity(0.6), lineWidth: 1)
    case .current: shape.fill(Color.success.opacity(0.4))
    case .ahead: shape.fill(Color.surface3)
    }
  }
}

extension View {
  /// A task's progress under its bar, as wide as what's under it: the task's column, or both
  /// columns where the screen is two panes. On iPhone Duo it keeps to the page before the hinge.
  func taskProgressBar<Progress: View>(_ progress: Progress?) -> some View {
    modifier(TaskProgressBar(progress: progress))
  }
}

extension View {
  /// Main's `StoryFrame`: a story's dots in the bar's middle, on the ✕'s row. A vertical bar has no
  /// middle, so there they keep their row under it.
  func taskProgressBar(_ dots: StepDots?) -> some View {
    modifier(ProgressInBar(progress: dots))
  }

  /// A company's lesson shows no title, so its segments take the bar's middle too and leave the page
  /// to its picture. The screen still names itself with `navigationTitle`, whose place they take:
  /// `barName(_:)` would take them out with the title.
  /// `isShown` false on a last screen with nothing left to count, which keeps the segments' place.
  func taskProgressInBar(_ segments: TaskSegments?, isShown: Bool = true) -> some View {
    modifier(ProgressInBar(progress: segments, barWidth: 280, isShown: isShown))
  }
}

private struct ProgressInBar<Progress: View>: ViewModifier {
  let progress: Progress?
  var barWidth: CGFloat?
  var isShown = true

  @Environment(\.isToolbarVertical) private var isToolbarVertical

  func body(content: Content) -> some View {
    if let progress, !isToolbarVertical {
      content.toolbar {
        ToolbarItem(placement: .principal) {
          progress.frame(idealWidth: barWidth, maxWidth: barWidth)
            .opacity(isShown ? 1 : 0)
            .accessibilityHidden(!isShown)
        }
      }
    } else {
      content.modifier(
        TaskProgressBar(
          progress: progress.map { $0.opacity(isShown ? 1 : 0).accessibilityHidden(!isShown) }))
    }
  }
}

private struct TaskProgressBar<Progress: View>: ViewModifier {
  let progress: Progress?

  @State private var isSplit = false
  @State private var keyboardButtonRoom: CGFloat = 0

  // The page's own color behind the segments, so what scrolls under them never shows through, and
  // no line: at rest the bar and the page are one surface, as main's header is.
  func body(content: Content) -> some View {
    content
      .onPreferenceChange(PaneSplitKey.self) { isSplit = $0 }
      .onPreferenceChange(KeyboardButtonRoomKey.self) { keyboardButtonRoom = $0 }
      .safeAreaBar(edge: .top) {
        if let progress {
          progress
            .frame(maxWidth: isSplit ? .infinity : 680)
            .frame(maxWidth: .infinity)
            .scenePadding(.horizontal)
            .lonePage()
            .padding(.trailing, keyboardButtonRoom)
            .standsInForNavigationBar()
            .padding(.bottom, 4)
            .background(Color(.background))
        }
      }
  }
}
