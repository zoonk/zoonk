import SwiftUI

/// Everything an exam covers, in a heap: its subjects where they're known, among ones nobody can read.
/// `sorted` sends each subject to its row of the `WorthList` the heap turns into, in that order.
struct SubjectPile: View {
  private nonisolated static let width = 19.0

  /// Where each one lies, in `em` from the pile's corner, and its tilt; the last ones lie on top.
  private static let unreadSpots: [(x: Double, y: Double, tilt: Double, width: Double)] = [
    (8, 0, -3, 6), (13.6, 1.9, 7, 5.4), (0, 4.7, 4, 5), (13.8, 6.9, -5, 5.2), (0, 9, -6, 5),
    (13.4, 12.1, 4, 5.6), (0.2, 13.8, 5, 5), (8.4, 17.3, -2, 7),
  ]
  private enum Side: Sendable { case left, right }

  /// A subject's spot is from the side it lies on, so a long name runs across the pile instead of out
  /// of it.
  private static let spots: [(side: Side, inset: Double, y: Double, tilt: Double)] = [
    (.left, 0.8, 0.6, -6), (.right, 2.2, 3.5, 4), (.left, 2.2, 6.2, 2), (.right, 1.6, 8.8, -5),
    (.left, 1.6, 11.3, -3), (.right, 0.6, 13.6, 5), (.left, 2.8, 16.1, 3),
  ]
  /// A row of the list, in the pile's `em`.
  private nonisolated static let row = (x: 0.7, y: 1.35, height: 2.68)

  /// Their names in the notice's order; empty before it's read.
  let subjects: [String]
  let sorted: [String]

  @Environment(\.drawingEm) private var em

  var body: some View {
    ZStack(alignment: .topLeading) {
      ForEach(Self.unreadSpots, id: \.y) { spot in
        TextLine(share: 1)
          .padding(.horizontal, em)
          .frame(width: spot.width * em, height: 2.3 * em)
          .looseCard(Capsule(), em: em)
          .compositingGroup()
          .opacity(0.7)
          .rotationEffect(.degrees(spot.tilt))
          .offset(x: spot.x * em, y: spot.y * em)
      }

      ForEach(Array(Self.spots.enumerated()), id: \.offset) { index, spot in
        let subject = subjects.indices.contains(index) ? subjects[index] : nil
        let row = subject.flatMap(sorted.firstIndex)

        pill(subject)
          .rotationEffect(.degrees(row == nil ? spot.tilt : 0))
          .visualEffect { [em, pile = Self.width] content, pill in
            let x =
              row != nil
              ? Self.row.x * em
              : spot.side == .left
                ? spot.inset * em : (pile - spot.inset) * em - pill.size.width

            return content.offset(x: x)
          }
          .offset(y: (row.map { Self.row.y + Double($0) * Self.row.height } ?? spot.y) * em)
      }
    }
    .frame(width: Self.width * em, height: 19.5 * em, alignment: .topLeading)
  }

  private func pill(_ subject: String?) -> some View {
    HuggingWidth(range: (7 * em)...(15.5 * em)) {
      Group {
        if let subject {
          DrawnText(Text(withSigns: subject), weight: .semibold)
            .lineLimit(1)
        } else {
          TextLine(share: 1, color: Color(.foreground).opacity(0.25))
        }
      }
      .padding(.horizontal, 1.1 * em)
      .frame(maxWidth: .infinity)
    }
    .frame(height: 2.7 * em)
    .looseCard(Capsule(), em: em)
  }
}

/// As wide as its content asks for, within `range`.
private struct HuggingWidth: Layout {
  let range: ClosedRange<CGFloat>

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let content = subviews.first else { return .zero }
    let asked = content.sizeThatFits(.unspecified)
    let width = min(max(asked.width, range.lowerBound), range.upperBound)
    return CGSize(width: width, height: proposal.height ?? asked.height)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: CGPoint(x: bounds.minX, y: bounds.midY), anchor: .leading,
      proposal: ProposedViewSize(width: bounds.width, height: bounds.height))
  }
}

/// A recorded class, paused: slides, a teacher in the corner, and most of an hour to go.
struct VideoPlayer: View {
  private static let box = CGSize(width: 296, height: 185)
  private static let slidePiles: [(x: Double, rows: Int)] = [(62, 6), (112, 4), (162, 5)]

  /// Another picture is over it, where its play button would show as half a white circle.
  let isCovered: Bool

  @Environment(\.drawingEm) private var em

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 1.1 * em, style: .continuous)

    ZStack {
      Canvas { context, size in
        context.scaleBy(x: size.width / Self.box.width, y: size.height / Self.box.height)
        context.fill(Path(CGRect(origin: .zero, size: Self.box)), with: white(0.07))
        context.fill(
          Path(roundedRect: CGRect(x: 28, y: 24, width: 86, height: 7), cornerRadius: 3.5),
          with: white(0.16))

        for pile in Self.slidePiles {
          for row in 0..<pile.rows {
            context.fill(
              Path(
                roundedRect: CGRect(x: pile.x, y: 110 - Double(row) * 12, width: 36, height: 8),
                cornerRadius: 2.5),
              with: white(0.16))
          }
        }

        context.fill(
          Path(roundedRect: CGRect(x: 222, y: 18, width: 56, height: 56), cornerRadius: 10),
          with: white(0.1))
        context.fill(
          Path(ellipseIn: CGRect(x: 241, y: 30, width: 18, height: 18)), with: white(0.3))
        context.fill(
          Path(svg: "M232 74c0-11 8-17 18-17s18 6 18 17z"), with: white(0.3))
      }

      playButton
        .opacity(isCovered ? 0 : 1)
        .animation(.easeOut(duration: 0.15), value: isCovered)
      timeline
    }
    .frame(width: 18.5 * em, height: 18.5 * em * Self.box.height / Self.box.width)
    .foregroundStyle(.white)
    .clipShape(shape)
    .background {
      shape
        .fill(Color(art: 0x171717))
        .shadow(color: .black.opacity(0.2), radius: 0.875 * em, y: 0.5 * em)
    }
  }

  private func white(_ opacity: Double) -> GraphicsContext.Shading {
    .color(.white.opacity(opacity))
  }

  private var playButton: some View {
    let triangle = SVGShape(path: "M7 4.6v14.8L19 12z", box: 24)

    return
      triangle
      .fill(Color(art: 0x171717))
      .stroke(Color(art: 0x171717), style: StrokeStyle(lineWidth: 0.17 * em, lineJoin: .round))
      .frame(width: 1.7 * em, height: 1.7 * em)
      .offset(x: 0.1 * em)
      .frame(width: 4 * em, height: 4 * em)
      .background(.white, in: .circle)
  }

  private var timeline: some View {
    HStack(spacing: 0.8 * em) {
      Capsule()
        .opacity(0.3)
        .overlay { LeadingShare(share: 0.04, base: Capsule()) }
        .frame(height: 0.25 * em)
      DrawnText(Text(verbatim: "52:10").monospacedDigit(), size: 0.85, weight: .medium)
    }
    .padding(.horizontal, 1.2 * em)
    .padding(.bottom, 0.8 * em)
    .frame(maxHeight: .infinity, alignment: .bottom)
  }
}

/// A question's answers as lines, and what became of one of them.
struct AnswerLines: View {
  static let shares = [0.58, 0.44, 0.66]

  let marked: Int
  let color: Color
  let symbol: String
  /// In `em`.
  var height = 2.5

  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(spacing: 0.55 * em) {
      ForEach(Array(Self.shares.enumerated()), id: \.offset) { index, share in
        answer(share: share, isMarked: index == marked)
      }
    }
  }

  private func answer(share: Double, isMarked: Bool) -> some View {
    let box = RoundedRectangle(cornerRadius: 0.6 * em, style: .continuous)

    return HStack(spacing: 0) {
      TextLine(
        share: share, color: isMarked ? color.opacity(0.55) : Color(.foreground).opacity(0.15))

      if isMarked {
        DrawnSymbol(name: symbol, size: 0.95, weight: .semibold)
          .foregroundStyle(color)
      }
    }
    .padding(.horizontal, 0.9 * em)
    .frame(height: height * em)
    .background(isMarked ? color.opacity(0.1) : .clear, in: box)
    .overlay {
      box.strokeBorder(
        isMarked ? color : StagePaint.line, lineWidth: (isMarked ? 0.1 : 0.0625) * em)
    }
  }
}

/// A question answered wrong, on top of the next ones.
struct MissedQuestion: View {
  @Environment(\.drawingEm) private var em

  var body: some View {
    let card = RoundedRectangle(cornerRadius: 1.1 * em, style: .continuous)

    VStack(alignment: .leading, spacing: 0) {
      TextLine(share: 0.94, color: Color(.foreground).opacity(0.55))
      TextLine(share: 0.62, color: Color(.foreground).opacity(0.55))
        .padding(.top, 0.5 * em)
      AnswerLines(marked: 0, color: .destructive, symbol: "xmark", height: 2.4)
        .padding(.top, 0.95 * em)
    }
    .padding(1.05 * em)
    .looseCard(card, em: em)
    .padding(.bottom, 1.6 * em)
    .background(alignment: .bottom) {
      ZStack(alignment: .bottom) {
        next(card, inset: 2, opacity: 0.5)
        next(card, inset: 1, opacity: 0.75)
          .padding(.bottom, 0.8 * em)
      }
    }
    .frame(width: 17.5 * em)
  }

  private func next(_ card: RoundedRectangle, inset: Double, opacity: Double) -> some View {
    Color.clear
      .frame(height: 5 * em)
      .looseCard(card, em: em)
      .compositingGroup()
      .opacity(opacity)
      .padding(.horizontal, inset * em)
  }
}

/// A week with no study in it, and the buddy asleep on it. Nothing in it says what a learner owes.
struct WeekAway: View {
  private static let days = 7
  private static let buddy = 11.5
  /// From here to where the same buddy stands on the `RoadCard` the week turns into, in `em`.
  private static let road = CGSize(width: -3.8, height: -0.4)

  let isTurned: Bool

  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(spacing: -0.7 * em) {
      LearnersBuddy(expression: .sleepy, side: Self.buddy)
        .scaleEffect(isTurned ? RoadCard.buddy / Self.buddy : 1)
        .offset(
          isTurned ? CGSize(width: Self.road.width * em, height: Self.road.height * em) : .zero
        )
        .zIndex(1)

      HStack(spacing: 0) {
        ForEach(0..<Self.days, id: \.self) { day in
          if day > 0 { Spacer(minLength: 0) }
          Circle()
            .strokeBorder(StagePaint.line, lineWidth: 0.16 * em)
            .frame(width: 1.75 * em, height: 1.75 * em)
        }
      }
      .padding(1.3 * em)
      .looseCard(RoundedRectangle(cornerRadius: 1.1 * em, style: .continuous), em: em)
    }
    .frame(width: 18 * em)
  }
}

/// A language course's first words, in the learner's own language.
enum FirstWords {
  static let all: [LocalizedStringResource] = [
    .init("apple", table: "HowItWorks", comment: "One of a language course's first words."),
    .init("boy", table: "HowItWorks", comment: "One of a language course's first words."),
    .init("cat", table: "HowItWorks", comment: "One of a language course's first words."),
    .init("milk", table: "HowItWorks", comment: "One of a language course's first words."),
    .init("bread", table: "HowItWorks", comment: "One of a language course's first words."),
    .init("girl", table: "HowItWorks", comment: "One of a language course's first words."),
  ]
}

/// Words on cards with nothing to do with each other, the way many language courses begin.
struct WordCards: View {
  private static let tilts = [-4.0, 3, 2, -3, -2, 5]

  @Environment(\.drawingEm) private var em

  var body: some View {
    Grid(horizontalSpacing: 0.9 * em, verticalSpacing: 0.9 * em) {
      ForEach(0..<3) { row in
        GridRow {
          card(row * 2)
          card(row * 2 + 1)
        }
      }
    }
  }

  private func card(_ index: Int) -> some View {
    DrawnText(Text(FirstWords.all[index]), size: 1.35, weight: .semibold)
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .padding(.horizontal, 0.5 * em)
      .frame(width: 8.4 * em, height: 5 * em)
      .looseCard(RoundedRectangle(cornerRadius: em, style: .continuous), em: em)
      .rotationEffect(.degrees(Self.tilts[index]))
  }
}

struct WordPill: View {
  let word: LocalizedStringResource

  @Environment(\.drawingEm) private var em

  var body: some View {
    DrawnText(Text(word), size: 1.3, weight: .semibold)
      .lineLimit(1)
      .fixedSize()
      .padding(.horizontal, 1.4 * em)
      .frame(height: 3.2 * em)
  }
}

/// Ten words a few days on: each fainter than the last, then only the place where one was.
struct FadingWords: View {
  private static let left = [1, 0.78, 0.56, 0.38, 0.22, 0.12]
  private static let gone = 4

  @Environment(\.drawingEm) private var em

  var body: some View {
    FlowLayout(spacing: 0.75 * em, alignment: .center, rowAlignment: .center, rowSpacing: 0.75 * em)
    {
      ForEach(Array(Self.left.enumerated()), id: \.offset) { index, left in
        WordPill(word: FirstWords.all[index])
          .looseCard(Capsule(), em: em)
          .compositingGroup()
          .opacity(left)
      }

      ForEach(0..<Self.gone, id: \.self) { _ in
        Capsule()
          .strokeBorder(
            Color(.foreground).opacity(0.12),
            style: StrokeStyle(lineWidth: 0.12 * em, dash: [0.3 * em, 0.25 * em])
          )
          .frame(width: 4 * em, height: 3.2 * em)
      }
    }
    .frame(width: 19 * em)
  }
}

/// An app's wall of checked days, which counts coming back and nothing else.
struct DayWall: View {
  private static let count = 300
  private static let columns = 8
  private static let rows = 6

  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(alignment: .leading, spacing: 1.2 * em) {
      HStack(alignment: .firstTextBaseline, spacing: 0.4 * em) {
        DrawnText(Text(Self.count, format: .number), size: 3.4, weight: .bold)
          .tracking(-0.05 * 3.4 * em)
          .fixedSize()
        DrawnText(
          Text(
            "days in a row", tableName: "HowItWorks",
            comment:
              "After a big number, on a drawing of an app's wall of checked days: how many days in a row somebody opened it. Without the number."
          ), size: 1.1, weight: .medium
        )
        .foregroundStyle(.mutedForeground)
        .minimumScaleFactor(0.6)
      }
      .lineLimit(1)
      .frame(height: 3.4 * em)

      Grid(horizontalSpacing: 0.4 * em, verticalSpacing: 0.4 * em) {
        ForEach(0..<Self.rows, id: \.self) { _ in
          GridRow {
            ForEach(0..<Self.columns, id: \.self) { _ in
              RoundedRectangle(cornerRadius: 0.4 * em, style: .continuous)
                .fill(Color(.foreground).opacity(0.15))
                .aspectRatio(1, contentMode: .fit)
            }
          }
        }
      }
    }
    .padding(1.3 * em)
    .frame(width: 18 * em)
    .looseCard(RoundedRectangle(cornerRadius: 1.1 * em, style: .continuous), em: em)
  }
}

/// A browser with ten tabs open, about to begin.
struct BrowserTabs: View {
  /// The sites' own little marks.
  private static let marks: [Color] = [
    .vizAccent, .vizSecondary, .destructive, .success, .vizSeries5, .vizSecondary, .vizAccent,
    .success, .destructive, .vizAccent,
  ]

  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill

  var body: some View {
    let window = RoundedRectangle(cornerRadius: 1.1 * em, style: .continuous)

    VStack(spacing: 0) {
      HStack(spacing: 0.15 * em) {
        ForEach(Array(Self.marks.enumerated()), id: \.offset) { index, mark in
          if index == 0 { openTab(mark) } else { site(mark).frame(maxWidth: .infinity) }
        }
      }
      .frame(height: 2.1 * em)
      .padding(.horizontal, 0.7 * em)
      .padding(.top, 0.6 * em)
      .background(Color(.foreground).opacity(0.15))

      page
        .padding(em)
    }
    .clipShape(window)
    .frame(width: 19 * em)
    .looseCard(window, em: em)
  }

  private func site(_ mark: Color) -> some View {
    RoundedRectangle(cornerRadius: 0.22 * em, style: .continuous)
      .fill(mark)
      .frame(width: 0.75 * em, height: 0.75 * em)
  }

  private func openTab(_ mark: Color) -> some View {
    HStack(spacing: 0.4 * em) {
      site(mark)
      TextLine(share: 1)
    }
    .padding(.horizontal, 0.6 * em)
    .frame(width: 4 * em, height: 2.1 * em)
    .background(
      StagePaint.card,
      in: UnevenRoundedRectangle(
        topLeadingRadius: 0.5 * em, topTrailingRadius: 0.5 * em, style: .continuous))
  }

  private var page: some View {
    VStack(spacing: 1.1 * em) {
      TextLine(share: 0.46, height: 0.4)
        .padding(.horizontal, 0.9 * em)
        .frame(height: 1.9 * em)
        .background(fill, in: .capsule)

      HStack(alignment: .top, spacing: em) {
        VStack(spacing: 0.65 * em) {
          TextLine(share: 0.82, color: Color(.foreground).opacity(0.6), height: 0.75)
          TextLine(share: 1)
          TextLine(share: 0.94)
          TextLine(share: 0.98)
          TextLine(share: 0.6)
        }

        RoundedRectangle(cornerRadius: 0.7 * em, style: .continuous)
          .fill(Color.success.opacity(0.15))
          .frame(width: 5.6 * em, height: 5.6 * em)
      }
    }
  }
}
