import SwiftUI

/// A lesson's drawing: the tallest pile gives to the shortest until all three are even.
struct PilesCard: View {
  @Environment(\.drawingEm) private var em

  var body: some View {
    GeometryReader { room in
      PilesDrawing(scale: room.size.width / PilesDrawing.box.width)
    }
    .aspectRatio(PilesDrawing.box.width / PilesDrawing.box.height, contentMode: .fit)
    .frame(maxHeight: 12 * em)
    .padding(.horizontal, 1.1 * em)
  }
}

private struct PilesDrawing: View {
  static let box = CGSize(width: 240, height: 156)
  private static let block = CGSize(width: 46, height: 11)
  private static let step = 15.0
  private static let floor = 138.0
  private static let piles: [(x: Double, blocks: Int)] = [(24, 4), (97, 6), (170, 6)]
  private static let tallest = 8
  private static let even = 6
  /// The last pile's two extra blocks, which even the piles out.
  private static let moved = [4, 5]

  let scale: Double

  var body: some View {
    let top = Self.top(of: Self.even - 1)
    let across = (Self.piles[2].x - Self.piles[0].x) * scale

    ZStack(alignment: .topLeading) {
      ForEach(Self.piles, id: \.x) { pile in
        ForEach(0..<pile.blocks, id: \.self) { row in
          block(x: pile.x, row: row, color: Color(.foreground).opacity(0.18))
        }
      }

      ForEach(Array(Self.moved.enumerated()), id: \.offset) { index, row in
        block(x: Self.piles[0].x, row: row, color: .vizAccent)
          .travels(
            from: CGSize(
              width: across,
              height: -Double(Self.tallest - Self.moved.count + index - row) * Self.step * scale))
      }

      rule(y: top - 4, color: .vizHighlight, dash: [5 * scale, 5 * scale])
      rule(y: Self.floor + 1, color: Color(.foreground).opacity(0.25))

      hand(x: Self.piles[0].x + Self.block.width - 14, y: top + 6)
        .travels(
          from: CGSize(
            width: across, height: -Double(Self.tallest - Self.even) * Self.step * scale))
    }
    .frame(
      width: Self.box.width * scale, height: Self.box.height * scale, alignment: .topLeading)
  }

  private static func top(of row: Int) -> Double { floor - Double(row + 1) * step }

  private func block(x: Double, row: Int, color: Color) -> some View {
    RoundedRectangle(cornerRadius: 3 * scale, style: .continuous)
      .fill(color)
      .frame(width: Self.block.width * scale, height: Self.block.height * scale)
      .offset(x: x * scale, y: Self.top(of: row) * scale)
  }

  private func rule(y: Double, color: Color, dash: [CGFloat] = []) -> some View {
    Path { path in
      path.move(to: CGPoint(x: 10 * scale, y: y * scale))
      path.addLine(to: CGPoint(x: 230 * scale, y: y * scale))
    }
    .stroke(color, style: StrokeStyle(lineWidth: 2 * scale, lineCap: .round, dash: dash))
  }

  /// The learner's finger, on the blocks it moved.
  private func hand(x: Double, y: Double) -> some View {
    let side = 24 * 1.35 * scale
    let shape = SVGShape(
      path:
        "M8 13V4.5a1.7 1.7 0 0 1 3.4 0V11l5.4 1.1a2.6 2.6 0 0 1 2.1 2.9l-.7 4.6a3 3 0 0 1-3 2.6H11a4 4 0 0 1-3.2-1.6l-3.6-4.9a1.7 1.7 0 0 1 2.6-2.2z",
      box: 24)

    return
      shape
      .fill(Color(.background))
      .stroke(
        Color(.foreground),
        style: StrokeStyle(lineWidth: 1.6 * 1.35 * scale, lineCap: .round, lineJoin: .round)
      )
      .frame(width: side, height: side)
      .offset(x: x * scale, y: y * scale)
  }
}

/// A question back on another day, now answered right.
struct ReturnsCard: View {
  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(alignment: .leading, spacing: 0.55 * em) {
      HStack(spacing: 0.5 * em) {
        DrawnSymbol(name: "calendar.badge.clock", size: 1)
        DrawnText(
          Text(
            "A few days later", tableName: "HowItWorks",
            comment:
              "On a drawing of a question that comes back: when it returns. No exact number of days."
          ), weight: .medium)
      }
      .foregroundStyle(.mutedForeground)
      .lineLimit(1)
      .frame(height: 1.4 * em)
      .padding(.bottom, 0.15 * em)

      AnswerLines(marked: 1, color: .success, symbol: "checkmark")
    }
    .padding(em)
  }
}

/// The learner's own buddy, `side` in `em`.
struct LearnersBuddy: View {
  let expression: BuddyExpression
  let side: Double
  var showsFace = false

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.drawingEm) private var em

  var body: some View {
    BuddyCharacter(
      look: learner.summary.value?.buddy ?? BuddyLook(), expression: expression,
      crop: showsFace ? .face : .whole
    )
    .environment(\.celebrates, false)
    .frame(width: side * em, height: side * em)
  }
}

/// The learner's place on the road, where they left it.
struct RoadCard: View {
  /// How large the buddy on it stands, in `em`.
  static let buddy = 8.0

  @Environment(\.drawingEm) private var em

  var body: some View {
    HStack(spacing: 0) {
      DrawnSymbol(name: "checkmark", size: 0.85, weight: .bold)
        .foregroundStyle(Color(.background))
        .frame(width: 1.9 * em, height: 1.9 * em)
        .background(Color.success, in: .circle)

      Spacer(minLength: 0)
      here
      Spacer(minLength: 0)
      ahead
      Spacer(minLength: 0)
      ahead
      Spacer(minLength: 0)

      DrawnSymbol(name: "flag", size: 1.25)
        .padding(.leading, 0.3 * em)
        .background(StagePaint.card)
    }
    .background {
      Rectangle().fill(StagePaint.line).frame(height: 0.14 * em)
    }
    .padding(.top, 7 * em)
    .padding(.horizontal, 1.5 * em)
    .padding(.vertical, 2.4 * em)
  }

  private var here: some View {
    DrawnText(Text(2, format: .number), size: 1.2, weight: .semibold)
      .foregroundStyle(.successText)
      .frame(width: 3.3 * em, height: 3.3 * em)
      .background(StagePaint.card, in: .circle)
      .overlay { Circle().strokeBorder(Color.success, lineWidth: 0.2 * em) }
      .background {
        Circle().fill(Color.success.opacity(0.18)).padding(-0.4 * em)
      }
      .overlay(alignment: .top) {
        LearnersBuddy(expression: .sleepy, side: Self.buddy)
          .offset(y: -(Self.buddy + 0.1) * em)
      }
  }

  private var ahead: some View {
    Circle()
      .fill(StagePaint.card)
      .strokeBorder(StagePaint.line, lineWidth: 0.1 * em)
      .frame(width: 1.9 * em, height: 1.9 * em)
  }
}

/// A list's rows on a card, the learner's next one on its tint.
private struct StoryRow<Content: View>: View {
  let isNext: Bool
  var isDone = false
  var padding = 0.7
  @ViewBuilder let content: Content

  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill

  var body: some View {
    HStack(spacing: 0.8 * em) {
      Group {
        if isDone {
          DrawnSymbol(name: "checkmark", size: 0.85, weight: .bold)
            .foregroundStyle(.success)
        } else {
          PlaceDot(isNext: isNext)
        }
      }
      .frame(width: 0.75 * em)

      content
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, 0.8 * em)
    .padding(.vertical, padding * em)
    .background {
      if isNext {
        RoundedRectangle(cornerRadius: 0.6 * em, style: .continuous).fill(fill)
      }
    }
  }
}

/// A language course's first chapters, each something to do, in place of a word list.
struct SituationsCard: View {
  private static let first: [LocalizedStringResource] = [
    .init(
      "Meet someone", table: "HowItWorks",
      comment: "A language course's chapter, named after what you do in it."),
    .init(
      "Order a drink at a café", table: "HowItWorks",
      comment: "A language course's chapter, named after what you do in it."),
    .init(
      "Ask for directions", table: "HowItWorks",
      comment: "A language course's chapter, named after what you do in it."),
    .init(
      "Buy something in a shop", table: "HowItWorks",
      comment: "A language course's chapter, named after what you do in it."),
  ]

  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(alignment: .leading, spacing: 0.1 * em) {
      ForEach(Array(Self.first.enumerated()), id: \.offset) { index, situation in
        StoryRow(isNext: index == 0) {
          StoryRowName(text: Text(situation), isNext: index == 0)
        }
      }
    }
    .padding(0.7 * em)
  }
}

private struct StoryRowName: View {
  let text: Text
  let isNext: Bool

  var body: some View {
    DrawnText(text, size: isNext ? 1.0625 : 1, weight: isNext ? .semibold : .medium)
      .lineLimit(2)
  }
}

/// A few lessons of a plan, the learner on one of them: the ones before it are done. A plain line for
/// each that has no name yet.
struct LessonLinesCard: View {
  private static let lines = [0.72, 0.64, 0.52, 0.7]

  let here: Int
  /// What the one the learner is on is called; nil while it has no name.
  var title: String?

  @Environment(\.drawingEm) private var em

  var body: some View {
    VStack(alignment: .leading, spacing: 0.2 * em) {
      ForEach(Array(Self.lines.enumerated()), id: \.offset) { index, share in
        StoryRow(isNext: index == here, isDone: index < here, padding: index == here ? 0.9 : 0.7) {
          if index == here, let title {
            StoryRowName(text: Text(withSigns: title), isNext: true)
          } else {
            TextLine(
              share: share, color: Color(.foreground).opacity(index == here ? 0.6 : 0.15))
          }
        }
      }
    }
    .padding(0.7 * em)
  }
}

/// A conversation by its voices, which needs no words in any language.
struct TalkCard: View {
  private static let turns: [(isLearner: Bool, bars: [Double])] = [
    (false, [5, 9, 14, 8, 12, 6, 10, 15, 9, 5, 8, 4]),
    (true, [4, 10, 16, 11, 7, 13, 17, 9, 12, 6]),
    (false, [6, 12, 8, 15, 10, 5, 9]),
  ]

  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill

  var body: some View {
    VStack(spacing: 0.7 * em) {
      ForEach(Array(Self.turns.enumerated()), id: \.offset) { _, turn in
        HStack(spacing: 0.2 * em) {
          ForEach(Array(turn.bars.enumerated()), id: \.offset) { _, height in
            Capsule().frame(width: 0.2 * em, height: height / 12 * em)
          }
        }
        .foregroundStyle(turn.isLearner ? Color(.background) : .mutedForeground)
        .padding(.horizontal, 1.1 * em)
        .frame(height: 3.2 * em)
        .background(
          turn.isLearner ? Color(.foreground) : fill, in: bubble(isLearner: turn.isLearner)
        )
        .frame(maxWidth: .infinity, alignment: turn.isLearner ? .trailing : .leading)
      }
    }
    .padding(1.1 * em)
  }

  private func bubble(isLearner: Bool) -> UnevenRoundedRectangle {
    let round = 1.1 * em
    let tail = 0.3 * em

    return UnevenRoundedRectangle(
      topLeadingRadius: round, bottomLeadingRadius: isLearner ? round : tail,
      bottomTrailingRadius: isLearner ? tail : round, topTrailingRadius: round,
      style: .continuous)
  }
}

/// One word, and the days it comes back on.
struct WordReturnsCard: View {
  @Environment(\.drawingEm) private var em
  @Environment(\.drawingFill) private var fill

  var body: some View {
    VStack(spacing: 1.2 * em) {
      WordPill(word: FirstWords.all[0])
        .background(fill, in: .capsule)
      WordReturns()
    }
    .padding(1.1 * em)
  }
}

/// How many days later a word returns each time it's known, each landing further on.
private struct WordReturns: View {
  private static let box = CGSize(width: 252, height: 93)
  private static let floor = 52.0
  private static let start = 4.0
  /// Core's `WORD_INTERVAL_DAYS`, and where each lands: further apart each time.
  private static let landings: [(days: Int, x: Double)] = [
    (1, 24), (3, 58), (7, 100), (14, 156), (30, 232),
  ]

  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    let unit = Text(
      "days", tableName: "HowItWorks",
      comment:
        "The unit under the numbers 1, 3, 7, 14 and 30, on a drawing of how many days later a word returns each time."
    )

    Canvas { context, size in
      let scale = size.width / Self.box.width

      func at(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x * scale, y: y * scale) }

      var ground = Path()
      ground.move(to: at(0, Self.floor))
      ground.addLine(to: at(Self.box.width, Self.floor))
      context.stroke(
        ground, with: .color(Color(.foreground).opacity(0.15)), lineWidth: 1.5 * scale)

      var from = Self.start

      for (_, x) in Self.landings {
        var hop = Path()
        hop.move(to: at(from, Self.floor))
        hop.addQuadCurve(
          to: at(x, Self.floor),
          control: at((from + x) / 2, Self.floor - 14 - (x - from) * 0.62))
        context.stroke(
          hop, with: .color(Color(.foreground).opacity(0.35)),
          style: StrokeStyle(
            lineWidth: 2.25 * scale, lineCap: .round, dash: [0.5 * scale, 4.5 * scale]))
        from = x
      }

      for (days, x) in Self.landings {
        let center = at(x, Self.floor)
        let radius = 6 * scale
        context.fill(
          Path(
            ellipseIn: CGRect(
              x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)),
          with: .color(.success))
        context.draw(
          Text(days, format: .number)
            .font(TypeStyle.drawn(13 * scale, .semibold, legibility: legibility))
            .foregroundStyle(Color(.foreground)),
          at: at(x, Self.floor + 19))
      }

      context.draw(
        unit
          .font(TypeStyle.drawn(11 * scale, .medium, legibility: legibility))
          .foregroundStyle(Color.mutedForeground),
        at: at(Self.landings.last?.x ?? 0, Self.floor + 35))
    }
    .aspectRatio(Self.box.width / Self.box.height, contentMode: .fit)
  }
}
