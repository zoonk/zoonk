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

    private var tint: Color {
      switch self {
      case .lesson(_, true), .icon(_, true): .muted
      case .lesson, .icon, .finish: hue.opacity(0.14)
      case .activity(.challenge): hue.opacity(0.13)
      case .activity: hue.opacity(0.15)
      }
    }

    @MainActor @ViewBuilder func mark(side: CGFloat) -> some View {
      switch self {
      case .icon(let url, let held):
        LessonArt(url: url, inColor: !held, side: side)
      case .lesson(nil, _):
        LessonPlaceholder(side: side)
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

    /// A lesson's picture is a sticker, put down by hand on its cover.
    @MainActor @ViewBuilder fileprivate func onCover(side: CGFloat) -> some View {
      switch self {
      case .icon, .lesson(.some, _): mark(side: side).rotationEffect(.degrees(6))
      case .lesson(nil, false): LessonPlaceholder(side: side, tint: .success)
      default: mark(side: side)
      }
    }

    /// What a card's paper repeats; what's held goes without, as it does without color.
    @MainActor @ViewBuilder private var paper: some View {
      switch self {
      case .icon(_, true), .lesson(_, true): EmptyView()
      case .icon(let url, _):
        LoadedLessonPicture(url: url) { picture, _ in
          if let picture { Self.paper(picture) }
        }
      case .lesson(let picture?, _): Self.paper(picture)
      case .lesson(nil, _): CoverPaper(size: 46) { LessonPlaceholder(side: 92, tint: .success) }
      case .activity(.challenge): CoverPaper(size: 46) { TricksterCharacter(faceOnly: true) }
      default: CoverPaper(size: 46) { mark(side: 92) }
      }
    }

    @MainActor private static func paper(_ picture: LessonPicture) -> some View {
      CoverPaper(size: 60) { picture.image(inColor: false, ink: .success) }
    }

    @MainActor func tile(height: CGFloat) -> some View {
      tint
        .frame(height: height)
        .overlay { mark(side: min(128, height * 0.82)) }
        .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    }

    /// Behind a cover's words, or over them on a phone, with how far the lesson got along its edge.
    @MainActor fileprivate func face(
      side: CGFloat, width: CGFloat? = nil, progress: Double?
    ) -> some View {
      tint
        .overlay {
          if width != nil { paper }
        }
        .overlay(alignment: .trailing) {
          onCover(side: side).frame(maxWidth: width ?? .infinity)
        }
        .overlay(alignment: .bottom) {
          if let progress {
            Meter(value: progress, height: 4)
          }
        }
    }
  }

  let art: Art
  let title: String
  let line: String
}

/// What's next in Learn: a `Cover` with its stage's picture and how far it got along the edge.
struct NextCover<Actions: View>: View {
  let cover: StudyCover
  var progress: Double?
  /// "Asked a lot" on the picture's corner.
  var askedOften = false
  /// Why the last press didn't go through, under the buttons it was made on.
  var failure: LocalizedStringResource?
  @ViewBuilder let actions: () -> Actions

  var body: some View {
    Cover(title: cover.title, line: cover.line, failure: failure) { side, width in
      cover.art.face(side: side, width: width, progress: progress)
    } tag: {
      if askedOften {
        FrequencyChip()
          .background(
            Color(.background), in: .rect(cornerRadius: Radius.sm, style: .continuous)
          )
          .dynamicTypeSize(...DynamicTypeSize.accessibility2)
      }
    } chip: {
      EmptyView()
    } fields: {
      EmptyView()
    } actions: {
      actions()
    } note: {
      EmptyView()
    }
  }
}

extension CoverShelf where Cards == LessonCards, Rows == StageLessons? {
  /// What's next with the rest of its stage.
  init(
    lessons: [StageLessons.Lesson], busy: String? = nil,
    open: @escaping (StageLessons.Lesson) -> Void = { _ in },
    @ViewBuilder cover: @escaping () -> Cover
  ) {
    self.init(
      cover: cover, cards: { LessonCards(lessons: lessons, busy: busy, open: open) },
      rows: { lessons.isEmpty ? nil : StageLessons(lessons: lessons, busy: busy, open: open) })
  }
}

struct StageLessons: View {
  static let markSize = 32.0

  struct Lesson: Identifiable {
    let id: String
    let title: String
    let art: StudyCover.Art
    let done: Bool
    /// Done without being studied, since the learner already knew it.
    var known = false
    /// At the row's end, such as the stage a fight left to win follows.
    var detail: String?

    @MainActor func picture(side: CGFloat) -> some View {
      Group {
        if case .lesson(let picture?, _) = art {
          picture.image(inColor: done && !known)
        } else if case .icon(let url, _) = art {
          LessonArt(url: url, inColor: done && !known, side: side)
        } else {
          art.mark(side: side)
        }
      }
      .frame(width: side, height: side)
    }

    @MainActor @ViewBuilder var end: some View {
      if known {
        RowSymbol("forward.fill").foregroundStyle(.mutedForeground).accessibilityHidden(true)
      } else if done {
        RowSymbol("checkmark").foregroundStyle(.success).accessibilityHidden(true)
      } else if let detail {
        Text(verbatim: detail).typeStyle(.data).foregroundStyle(.mutedForeground)
      }
    }
  }

  let lessons: [Lesson]
  var busy: String?
  let open: (Lesson) -> Void

  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    VStack(spacing: 0) {
      ForEach(lessons) { lesson in
        LessonButton(lesson: lesson, open: open) {
          row(lesson)
            .coveredBySpinner(busy == lesson.id, alignment: .trailing)
            .contentShape(.rect)
        }
      }
    }
    .layoutBlock(.rows(.listGroup))
  }

  private func row(_ lesson: Lesson) -> some View {
    let cap = TypeStyle.rowTitle.uiFont(size, legibility: legibility).capHeight
    return MarkedRow(stackedSpacing: 8) {
      lesson.picture(side: Self.markSize)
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
      if lesson.done || lesson.detail != nil {
        lesson.end.layoutPart(lesson.done ? .end : .value)
      }
    }
    .padding(.vertical, 8)
    .layoutRow(.listGroup)
  }
}

private struct LessonButton<Label: View>: View {
  let lesson: StageLessons.Lesson
  let open: (StageLessons.Lesson) -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button {
      open(lesson)
    } label: {
      label
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(verbatim: lesson.title))
    .accessibilityValue(value)
  }

  private var value: Text {
    if lesson.known { return Text(.passedOver) }
    return lesson.done
      ? Text(
        "Done", tableName: "Plan",
        comment: "[completion-status] Spoken state of a lesson done")
      : Text(verbatim: lesson.detail ?? "")
  }
}

/// Each lesson as a card: its picture, its name and, in the corner, what its row has at its end.
struct LessonCards: View {
  let lessons: [StageLessons.Lesson]
  let busy: String?
  let open: (StageLessons.Lesson) -> Void

  var body: some View {
    ForEach(lessons) { lesson in
      LessonButton(lesson: lesson, open: open) {
        PictureCard(name: lesson.title, isQuiet: lesson.done) { side in
          lesson.picture(side: side)
        } corner: {
          // A lesson that's waiting has nothing there for the spinner to cover.
          ZStack(alignment: .trailing) {
            Color.clear.frame(width: 16, height: 16)
            lesson.end
          }
          .coveredBySpinner(busy == lesson.id, alignment: .trailing)
        } foot: {
          EmptyView()
        }
      }
    }
  }
}
