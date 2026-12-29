import SwiftUI

struct StudyCover {
  enum Art {
    case lesson(LessonPicture?, held: Bool = false)
    case activity(LearnKind)
    case finish

    private var hue: Color {
      switch self {
      case .lesson(_, true): Color(.foreground)
      case .lesson, .finish: .success
      case .activity(.challenge): .trickster
      case .activity(let kind): kind.color
      }
    }

    private var tint: Color {
      switch self {
      case .lesson(_, true): .muted
      case .lesson, .finish: hue.opacity(0.14)
      case .activity(.challenge): hue.opacity(0.13)
      case .activity: hue.opacity(0.15)
      }
    }

    @ViewBuilder func mark(side: CGFloat) -> some View {
      switch self {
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
      case .lesson: LearnKind.lesson.systemImage
      case .activity(let kind): kind.systemImage
      case .finish: "flag"
      }
    }

    func tile(height: CGFloat, rounded: Bool, progress: Double? = nil, side: CGFloat = 112)
      -> some View
    {
      tint
        .frame(height: height)
        .overlay { mark(side: min(side, height * 0.82)) }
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

extension Color {
  static let trickster = Color(art: 0x7C4DFF)
}

struct NextCover<Actions: View>: View {
  let cover: StudyCover
  var progress: Double?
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
            .frame(minWidth: 276, minHeight: 208)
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
    windowHeight > 0 ? min(152, max(104, windowHeight * 0.18)) : 152
  }

  private func words(wide: Bool) -> some View {
    let title: TypeStyle = wide ? .section : .stepHeading
    let line: TypeStyle = wide ? .lessonContext : .smallPassage
    return VStack(alignment: .leading, spacing: wide ? 8 : 4) {
      Text(verbatim: cover.title)
        .typeStyle(title)
        .wholeWords(cover.title, in: title, balanced: true)
        .accessibilityAddTraits(.isHeader)
      Text(verbatim: cover.line)
        .typeStyle(line)
        .foregroundStyle(.mutedForeground)
        .fixedSize(horizontal: false, vertical: true)
        .frame(minHeight: 2 * line.rowHeight(size), alignment: .topLeading)

      if wide { Spacer(minLength: 0) }

      EqualButtonRow(spacing: 10) { actions() }
        .controlSize(.large)
        .minimumScaleFactor(0.8)
        .padding(.top, wide ? 0 : 10)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.vertical, wide ? 6 : 0)
  }
}

struct StageLessons: View {
  struct Lesson: Identifiable {
    let id: String
    let title: String
    let art: StudyCover.Art
    let done: Bool
  }

  let lessons: [Lesson]
  let open: (Lesson) -> Void

  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    VStack(spacing: 0) {
      ForEach(lessons.filter { !$0.done } + lessons.filter(\.done)) { lesson in
        Button {
          open(lesson)
        } label: {
          row(lesson)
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
        } else {
          lesson.art.mark(side: 32)
        }
      }
      .frame(width: 32, height: 32)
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
