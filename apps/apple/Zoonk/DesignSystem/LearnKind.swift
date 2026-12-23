import SwiftUI

/// Mirrors main's `KIND_MARKS`: kinds doing the same job share a hue and differ by their symbol.
enum LearnKind {
  case challenge
  case conversation
  case essay
  case lesson
  case mindMap
  case mistakes
  case mock
  case practice
  case review
  case test

  var color: Color {
    switch self {
    case .lesson:
      .mutedForeground
    case .mistakes, .practice, .review:
      Color(.kindReview)
    case .challenge, .mock, .test:
      Color(.kindMock)
    case .conversation, .essay:
      Color(.kindConversation)
    case .mindMap:
      Color(.kindMindMap)
    }
  }

  var dotColor: Color {
    self == .lesson ? .faint : color
  }

  /// Main's `useKindName`: a kind of study step in a word or two, for the chip over a stop's title.
  var name: String {
    switch self {
    case .lesson: String(localized: "Lesson", table: "Session", comment: "A kind of study step")
    case .review:
      String(localized: "Review", table: "Session", comment: "[noun] A kind of study step")
    case .practice:
      String(localized: "Practice", table: "Session", comment: "[noun] A kind of study step")
    case .mistakes:
      String(localized: "Mistakes", table: "Session", comment: "A kind of study step")
    case .mock: String(localized: "Mock exam", table: "Session", comment: "A kind of study step")
    case .challenge:
      String(localized: "The Trickster", table: "Session", comment: "A kind of study step")
    case .essay: String(localized: "Writing", table: "Session", comment: "A kind of study step")
    case .conversation:
      String(localized: "Call", table: "Session", comment: "A kind of study step")
    case .mindMap:
      String(localized: "Mind maps", table: "Session", comment: "A kind of study step")
    case .test:
      String(localized: "Test on every topic", table: "Session", comment: "A kind of study step")
    }
  }

  var systemImage: String {
    switch self {
    case .challenge: "figure.fencing"
    case .conversation: "bubble.left.and.bubble.right"
    case .essay: "pencil.line"
    case .lesson: "book"
    case .mindMap: ActionIcon.mindMap.rawValue
    case .mistakes: "square.and.pencil"
    case .mock: "timer"
    case .practice: "dumbbell"
    case .review: "arrow.counterclockwise"
    case .test: "checklist"
    }
  }
}

/// A row that opens a place passes that place's `symbol` in the kind's color.
struct KindMark: View {
  let kind: LearnKind
  var symbol: String?

  var body: some View {
    RowSymbol(systemImage)
      .foregroundStyle(kind.color)
  }

  private var systemImage: String {
    symbol ?? kind.systemImage
  }
}

struct KindDot: View {
  let kind: LearnKind

  var body: some View {
    Image(systemName: "circle.fill")
      .imageScale(.small)
      .typeStyle(.small)
      .foregroundStyle(kind.dotColor)
      .accessibilityHidden(true)
  }
}
