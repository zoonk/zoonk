import SwiftUI

/// The lesson's last question: one new situation at a time, tapped onto the ending it goes with. What
/// has landed stays, so at the end the whole lesson is on one screen.
struct DrawnBoardView: View {
  static let whyId = "drawn-board-why"

  @Environment(\.isPaneSplit) private var isPaneSplit
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var misses: [String: Int] = [:]

  let stage: DrawingStage
  let board: DrawnBoard
  let fields: CategorizeFields
  let prompt: String
  let placing: DrawnPlacing
  let part: LessonStepPart
  let tap: @MainActor (String) -> Bool?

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
      situation(inHand)

      Text(
        "Tap the drawing that fits", tableName: "Player",
        comment:
          "Over a few small drawings, one for each way the lesson's idea can end: the learner taps the one the situation above goes with."
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .opacity(inHand == nil ? 0 : 1)
      .accessibilityHidden(true)

      endings

      if let why = placing.tried.last.flatMap({ _ in inHand?.why }) {
        LessonRichText(why)
          .typeStyle(.body)
          .foregroundStyle(.destructiveText)
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, 12)
          .padding(.vertical, 8)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(
            .destructiveSoft, in: .rect(cornerRadius: Radius.xl, style: .continuous)
          )
          .id(Self.whyId)
      }
    }
    .frame(maxWidth: DrawingView.maximumWidth)
    .frame(maxWidth: .infinity)
    .activityPanel()
    .animation(reduceMotion ? nil : .snappy(duration: 0.35), value: placing.landed)
  }

  /// Every situation takes the same room, so the endings never move under a finger.
  private func situation(_ inHand: DrawnPlacing.Situation?) -> some View {
    ZStack {
      ForEach(placing.situations) { situation in
        let isShown = situation.id == inHand?.id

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

  private var endings: some View {
    let columns = isStacked ? 1 : fields.groups.count == 3 ? 3 : 2

    return Grid(horizontalSpacing: 8, verticalSpacing: 8) {
      ForEach(Array(stride(from: 0, to: fields.groups.count, by: columns)), id: \.self) { start in
        GridRow {
          ForEach(fields.groups[start..<min(start + columns, fields.groups.count)]) { group in
            ending(group, isWide: columns != 3)
          }
        }
      }
    }
  }

  @ViewBuilder
  private func ending(_ group: CategorizeFields.Group, isWide: Bool) -> some View {
    let landed = placing.landed(in: group.id)
    let isTried = placing.tried.contains(group.id)
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    Button {
      guard let isRight = tap(group.id) else { return }
      if !isRight { misses[group.id, default: 0] += 1 }
    } label: {
      VStack(spacing: 6) {
        if let ending = board.endings.first(where: { $0.groupId == group.id }) {
          SmallDrawing(stage: stage, place: ending.place, part: ending.part)
            .frame(maxWidth: .infinity)
            .frame(height: isWide ? 60 : 76)
            .opacity(isTried ? 0.4 : 1)
        }

        let label = LessonRichText(group.label)
          .typeStyle(.rowTitle.weight(.semibold))
          .foregroundStyle(Color(.foreground))
          .multilineTextAlignment(isWide ? .leading : .center)

        if isWide {
          HStack(spacing: 4) {
            label.frame(maxWidth: .infinity, alignment: .leading)
            LandingPlace(landed: landed.map(icon), isOpen: placing.inHand != nil)
          }
          .padding(.leading, 6)
        } else {
          label
          Spacer(minLength: 0)
          LandingPlace(landed: landed.map(icon), isOpen: placing.inHand != nil)
        }
      }
      .padding(.horizontal, 4)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.systemBackground), in: shape)
      .overlay {
        shape.strokeBorder(
          landed.isEmpty
            ? isTried ? Color.destructive.opacity(0.5) : .border : .vizAccent, lineWidth: 2)
      }
      .overlay(alignment: .topTrailing) {
        if isTried {
          Image(systemName: "xmark")
            .typeStyle(.meta.weight(.bold).symbol())
            .foregroundStyle(.destructiveText)
            .frame(width: 24, height: 24)
            .background(Color(.systemBackground), in: .circle)
            .overlay(Circle().strokeBorder(.border))
            .padding(6)
        }
      }
      .contentShape(shape)
    }
    .buttonStyle(EndingStyle())
    .disabled(placing.inHand == nil || isTried)
    .keyframeAnimator(initialValue: 0.0, trigger: reduceMotion ? 0 : misses[group.id] ?? 0) {
      view, x in
      view.offset(x: x)
    } keyframes: { _ in
      CubicKeyframe(-5, duration: 0.075)
      CubicKeyframe(5, duration: 0.15)
      CubicKeyframe(0, duration: 0.075)
    }
    .accessibilityLabel(Text(verbatim: LessonRichText.spoken(group.label)))
    .accessibilityValue(
      Text(verbatim: landed.map { LessonRichText.spoken($0.text) }.joined(separator: ", ")))
  }

  private func icon(_ situation: DrawnPlacing.Situation) -> LandingPlace.Landed {
    LandingPlace.Landed(id: situation.id, icon: stage.book.icons[situation.icon])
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

/// Where a situation lands on its ending: an open circle until one does.
private struct LandingPlace: View {
  struct Landed: Identifiable {
    let id: String
    let icon: LessonIcon?
  }

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let landed: [Landed]
  let isOpen: Bool

  var body: some View {
    HStack(spacing: 4) {
      if landed.isEmpty {
        Circle()
          .strokeBorder(
            Color.mutedForeground.opacity(0.4), style: StrokeStyle(lineWidth: 2, dash: [4, 4])
          )
          .frame(width: 36, height: 36)
          .opacity(isOpen ? 1 : 0)
      }

      ForEach(landed) { one in
        DrawnIcon(icon: one.icon, size: 26)
          .frame(width: 36, height: 36)
          .background(.vizAccentSoft, in: .circle)
          .overlay(Circle().strokeBorder(.vizAccent, lineWidth: 2))
          .transition(
            reduceMotion ? .identity : .offset(y: -46).combined(with: .scale(scale: 1.2)))
      }
    }
  }
}
