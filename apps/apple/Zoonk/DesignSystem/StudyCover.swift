import SwiftUI

struct StudyCover {
  enum Art {
    case lesson(LessonPicture?, held: Bool = false)
    case icon(String, held: Bool = false)
    case activity(LearnKind)
    case finish

    private var hue: Color {
      switch self {
      case .lesson(_, true), .icon(_, true): Color(.foreground)
      case .lesson, .icon, .finish: .success
      case .activity(.challenge): Color(.trickster)
      case .activity(let kind): kind.color
      }
    }

    private var isHeld: Bool {
      switch self {
      case .lesson(_, let held), .icon(_, let held): held
      case .activity, .finish: false
      }
    }

    private var tint: Color {
      switch self {
      case .lesson(_, true), .icon(_, true): .muted
      case .lesson, .icon, .finish: hue.opacity(0.14)
      case .activity(.challenge): hue.opacity(0.13)
      case .activity: hue.opacity(0.15)
      }
    }

    @MainActor @ViewBuilder
    func mark(side: CGFloat, placeholder: Color = .mutedForeground) -> some View {
      switch self {
      case .icon(let url, let held):
        LessonArt(url: url, inColor: !held, side: side, placeholder: placeholder)
      case .lesson(nil, _):
        LessonPlaceholder(side: side, color: placeholder)
      case .lesson(let picture?, let held):
        picture.image(inColor: !held)
          .frame(width: side, height: side)
      case .activity(.challenge):
        TricksterCharacter(faceOnly: true)
          .frame(width: side, height: side)
      default:
        Image(systemName: symbol)
          .resizable().scaledToFit()
          .frame(width: side / 2, height: side / 2)
          .foregroundStyle(hue)
          .accessibilityHidden(true)
      }
    }

    private var symbol: String {
      switch self {
      case .lesson, .icon: LearnKind.lesson.systemImage
      case .activity(let kind): kind.systemImage
      case .finish: "flag"
      }
    }

    @MainActor func tile(
      height: CGFloat, rounded: Bool, progress: Double? = nil, side: CGFloat = 112
    )
      -> some View
    {
      tint
        .frame(height: height)
        .overlay {
          mark(side: min(side, height * 0.82), placeholder: isHeld ? .mutedForeground : hue)
        }
        .overlay(alignment: .bottom) {
          if let progress {
            Meter(value: progress, height: 4)
          }
        }
        .clipShape(.rect(cornerRadius: rounded ? Radius.xl : 0, style: .continuous))
    }
  }

  let art: Art
  let title: String
  let line: String
}

struct NextCover<Actions: View>: View {
  let cover: StudyCover
  var progress: Double?
  /// Why the last press didn't go through, under the buttons it was made on.
  var failure: LocalizedStringResource?
  @ViewBuilder let actions: () -> Actions

  @Environment(\.windowHeight) private var windowHeight
  @Environment(\.stacksContent) private var stacks
  @Environment(\.listRowGutter) private var gutter
  @Environment(\.dynamicTypeSize) private var size

  var body: some View {
    ViewThatFits(in: .horizontal) {
      if !stacks {
        HStack(spacing: 28) {
          cover.art.tile(height: 208, rounded: true, progress: progress)
            .frame(width: 272)
          words(wide: true)
            .frame(minWidth: 276, idealWidth: 276, maxWidth: .infinity, minHeight: 208)
        }
      }

      VStack(spacing: 16) {
        cover.art.tile(height: height, rounded: false, progress: progress)
          .padding(.horizontal, -gutter)
        words(wide: false)
      }
    }
  }

  private var height: CGFloat {
    if size.isAccessibilitySize { return 64 }
    return windowHeight > 0 ? min(152, max(104, windowHeight * 0.18)) : 152
  }

  private func words(wide: Bool) -> some View {
    let title: TypeStyle = wide ? .section : .stepHeading
    // At the largest sizes the line goes under the buttons, so the main one stays on the first screen.
    let buttonsFirst = size.isAccessibilitySize
    return VStack(alignment: .leading, spacing: wide ? 8 : 4) {
      Text(verbatim: cover.title)
        .typeStyle(title)
        .wholeWords(cover.title, in: title, balanced: true)
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .accessibilityAddTraits(.isHeader)
        .layoutBlock(.heading, text: Text(verbatim: cover.title))
      if !buttonsFirst { line(wide: wide) }

      if wide { Spacer(minLength: 0) }

      EqualButtonRow(spacing: 10) { actions() }
        .controlSize(.large)
        .minimumScaleFactor(0.8)
        .padding(.top, wide ? 0 : 10)

      if let failure {
        FailureLine(message: failure).typeStyle(.note).padding(.top, 4)
      }
      if buttonsFirst, !cover.line.isEmpty { line(wide: wide).padding(.top, 12) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.vertical, wide ? 6 : 0)
    .fixedSize(horizontal: false, vertical: !wide)
  }

  private func line(wide: Bool) -> some View {
    Text(verbatim: cover.line)
      .typeStyle(wide ? .lessonContext : .smallPassage)
      .foregroundStyle(.mutedForeground)
      .lineLimit(2...(size > .large ? 12 : wide ? 3 : 2))
      .fixedSize(horizontal: false, vertical: true)
  }
}

struct StageLessons: View {
  static let markSize = 32.0

  struct Lesson: Identifiable {
    let id: String
    let title: String
    let art: StudyCover.Art
    let done: Bool
  }

  let lessons: [Lesson]
  var busy: String?
  let open: (Lesson) -> Void

  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    VStack(spacing: 0) {
      ForEach(lessons) { lesson in
        Button {
          open(lesson)
        } label: {
          row(lesson)
            .coveredBySpinner(busy == lesson.id, alignment: .trailing)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: lesson.title))
        .accessibilityValue(
          lesson.done
            ? Text(
              "Done", tableName: "Plan",
              comment: "[completion-status] Spoken state of a lesson done")
            : Text(verbatim: ""))
      }
    }
    .layoutBlock(.rows(.listGroup))
  }

  private func row(_ lesson: Lesson) -> some View {
    let cap = TypeStyle.rowTitle.uiFont(size, legibility: legibility).capHeight
    return MarkedRow(stackedSpacing: 8) {
      Group {
        if case .lesson(let picture?, _) = lesson.art {
          picture.image(inColor: lesson.done)
        } else if case .icon(let url, _) = lesson.art {
          LessonArt(url: url, inColor: lesson.done, side: Self.markSize)
        } else {
          lesson.art.mark(side: Self.markSize)
        }
      }
      .frame(width: Self.markSize, height: Self.markSize)
      .layoutPart(.mark)
      .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + cap / 2 }
    } content: {
      Text(verbatim: lesson.title)
        .layoutPart(.label, text: Text(verbatim: lesson.title))
        .typeStyle(lesson.done ? .body : .rowTitle)
        .wholeWords(lesson.title, in: lesson.done ? .body : .rowTitle)
        .foregroundStyle(lesson.done ? .mutedForeground : Color(.foreground))
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
    } end: {
      if lesson.done {
        RowSymbol("checkmark").foregroundStyle(.success).layoutPart(.end).accessibilityHidden(true)
      }
    }
    .padding(.vertical, 8)
    .layoutRow(.listGroup)
  }
}

private struct LessonPlaceholder: View {
  let side: CGFloat
  let color: Color

  var body: some View {
    Image(systemName: LearnKind.lesson.systemImage)
      .resizable().scaledToFit().frame(width: side / 2, height: side / 2)
      .foregroundStyle(color).accessibilityHidden(true)
  }
}

struct LessonArt: View {
  let url: String
  let inColor: Bool
  let side: CGFloat
  var placeholder: Color = .mutedForeground
  @Environment(\.imageLoader) private var loader
  @State private var loaded: (url: String, picture: LessonPicture)?

  var body: some View {
    Group {
      if let picture = loaded?.url == url
        ? loaded?.picture : loader?.lessonPictures.object(forKey: url as NSString)
      {
        picture.image(inColor: inColor)
      } else {
        LessonPlaceholder(side: side, color: placeholder)
      }
    }
    .frame(width: side, height: side)
    .task(id: url) {
      guard let loader else { return }
      await loader.loadLessonPicture(url)
      if !Task.isCancelled, let picture = loader.lessonPictures.object(forKey: url as NSString) {
        loaded = (url, picture)
      }
    }
  }
}
