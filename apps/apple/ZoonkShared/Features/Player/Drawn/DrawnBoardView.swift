import SwiftUI

/// The lesson's last question: one new situation at a time, tapped onto the ending it goes with. What
/// has landed stays, so at the end the whole lesson is on one screen.
struct DrawnBoardView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit
  @Environment(\.lessonPageHeight) private var pageHeight
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let stage: DrawingStage
  let board: DrawnBoard
  let fields: CategorizeFields
  let prompt: String
  let placing: DrawnPlacing
  let part: LessonStepPart
  let tap: @MainActor (String) -> Void

  var body: some View {
    if isPaneSplit == (part == .screen) {
      DrawnTask(
        text: prompt, ask: (placing.inHand ?? placing.situations.last)?.ask ?? prompt)
    }

    if part == .turn { drawings }
  }

  private var drawings: some View {
    let inHand = placing.inHand

    return VStack(spacing: 12) {
      situation(inHand ?? placing.situations.last)

      VStack(spacing: 8) {
        ForEach(board.endings, id: \.groupId) { ending in
          row(ending)
        }
      }
    }
    .frame(maxWidth: DrawingView.maximumWidth)
    .frame(maxWidth: .infinity)
    .activityPanel()
    .animation(reduceMotion ? nil : .snappy(duration: 0.35), value: placing.landed)
  }

  /// Every situation takes the same room, so the endings never move under a finger.
  /// The last one stays with its question once everything is in place.
  private func situation(_ shown: DrawnPlacing.Situation?) -> some View {
    ZStack {
      ForEach(placing.situations) { situation in
        let isShown = situation.id == shown?.id

        HStack(spacing: 10) {
          DrawnIcon(icon: stage.book.icons[situation.icon], size: 40)
          LessonRichText(situation.text)
            .typeStyle(.snugReading.weight(.semibold))
            .foregroundStyle(Color(.foreground))
            .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.vertical, 8)
        .padding(.leading, 8)
        .padding(.trailing, 14)
        .activityBox()
        .opacity(isShown ? 1 : 0)
        .offset(y: isShown || reduceMotion ? 0 : -14)
        .accessibilityElement(children: .combine)
        .accessibilityHidden(!isShown)
      }
    }
  }

  private func row(_ ending: DrawnBoard.Ending) -> some View {
    let label = fields.groups.first { $0.id == ending.groupId }?.label ?? ""

    return Button {
      tap(ending.groupId)
    } label: {
      EndingRow(
        label: label, landed: placing.landed(in: ending.groupId), icons: stage.book.icons,
        isTried: placing.tried.contains(ending.groupId), why: why(at: ending.groupId),
        size: EndingSize(
          endings: board.endings.count, isLow: pageHeight < 640,
          hasPictures: board.endings.allSatisfy { $0.part != nil }),
        picture: ending.part.map { SmallDrawing(stage: stage, place: ending.place, part: $0) }
      )
    }
    .buttonStyle(EndingStyle())
    .disabled(placing.inHand == nil || placing.tried.contains(ending.groupId))
    .environment(\.answerArrives, true)
    .accessibilityLabel(Text(verbatim: LessonRichText.spoken(label)))
    .accessibilityValue(Text(verbatim: said(at: ending.groupId)))
  }

  /// Why the tap just made was wrong, said where it was made.
  private func why(at groupId: String) -> String? {
    placing.tried.last == groupId ? placing.inHand?.why : nil
  }

  private func said(at groupId: String) -> String {
    let miss = why(at: groupId).map {
      String(localized: "Not quite: \(LessonRichText.spoken($0))", table: "Activities")
    }
    let landed = placing.landed(in: groupId).map { LessonRichText.spoken($0.text) }
    return ([miss].compactMap(\.self) + landed).joined(separator: ", ")
  }
}

/// The more endings, the lower each row, so the question and all of them fit on a phone.
private struct EndingSize {
  let picture: CGSize
  /// A row keeps it when why a tap was wrong takes the picture's place.
  let height: CGFloat

  init(endings: Int, isLow: Bool, hasPictures: Bool) {
    switch hasPictures ? endings : .max {
    case ..<3:
      picture = CGSize(width: 188, height: isLow ? 88 : 124)
      height = isLow ? 104 : 140
    case 3:
      picture = CGSize(width: 172, height: isLow ? 68 : 96)
      height = isLow ? 84 : 112
    default:
      picture = CGSize(width: 148, height: isLow ? 52 : 74)
      height = isLow ? 68 : 90
    }
  }
}

/// One of the lesson's endings, as wide as the phone: its picture, its name and what landed there.
private struct EndingRow: View {
  @Environment(\.stacksContent) private var isStacked

  let label: String
  let landed: [DrawnPlacing.Situation]
  let icons: [String: LessonIcon]
  let isTried: Bool
  let why: String?
  let size: EndingSize
  /// Nil when the pictures don’t tell the endings apart.
  let picture: SmallDrawing?

  var body: some View {
    let layout =
      isStacked
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
      : AnyLayout(HStackLayout(spacing: 12))

    layout {
      if why == nil, let picture {
        picture
          .frame(width: size.picture.width, height: size.picture.height)
          .opacity(isTried ? 0.4 : 1)
      }

      VStack(alignment: .leading, spacing: 6) {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          LessonRichText(label)
            .typeStyle(.snugReading.weight(.semibold))
            .foregroundStyle(Color(.foreground))
            .multilineTextAlignment(.leading)

          if isTried {
            Spacer(minLength: 0)
            Image(systemName: "xmark")
              .typeStyle(.body.weight(.semibold).symbol())
              .foregroundStyle(.destructiveText)
          }
        }

        if let why {
          FeedbackLine.notQuite(why)
            .typeStyle(.body)
            .foregroundStyle(Color(.foreground))
            .multilineTextAlignment(.leading)
        }

        if !landed.isEmpty {
          LandedSituations(landed: landed, icons: icons)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.vertical, 8)
    .padding(.horizontal, picture == nil ? 16 : 8)
    .frame(maxWidth: .infinity, minHeight: size.height, alignment: .leading)
    .answerSurface(isTried ? .wrong : landed.isEmpty ? .idle : .right)
    .background(.boxBackground, in: .rect(cornerRadius: Radius.xl, style: .continuous))
  }
}

/// One that can't be tapped anymore keeps its colors: it's the lesson's ending, still to be read.
private struct EndingStyle: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
      .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
  }
}

private struct LandedSituations: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let landed: [DrawnPlacing.Situation]
  let icons: [String: LessonIcon]

  var body: some View {
    HStack(spacing: -12) {
      ForEach(landed) { one in
        DrawnIcon(icon: icons[one.icon], size: 24)
          .frame(width: 36, height: 36)
          .background(.boxBackground, in: .circle)
          .overlay(Circle().strokeBorder(.success, lineWidth: 1.5))
          .transition(
            reduceMotion ? .identity : .offset(y: -46).combined(with: .scale(scale: 1.2)))
      }
    }
  }
}
