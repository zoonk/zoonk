import SwiftUI

/// The lesson's last question: one new situation at a time, tapped onto the ending it goes with. A
/// wrong tap says why and they tap again, so it ends with every situation in its place.
struct DrawnBoardView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit
  @Environment(\.lessonPageHeight) private var pageHeight
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.windowWidth) private var windowWidth
  @State private var landing: Landing?
  @State private var iconFrame: CGRect?

  let stage: DrawingStage
  let board: DrawnBoard
  let fields: CategorizeFields
  let prompt: String
  let placing: DrawnPlacing
  let part: LessonStepPart
  let tap: @MainActor (String) -> Void

  private struct Landing: Equatable {
    let situation: DrawnPlacing.Situation
    let from: CGRect?
  }

  /// How long an answer stays marked right before it's an answer to the next question like the
  /// others.
  private static let rightSeconds = 1.2

  private var isLow: Bool { pageHeight < 640 }

  var body: some View {
    if isPaneSplit {
      switch part {
      case .screen: asked
      case .turn: endings
      }
    } else if part == .turn {
      VStack(alignment: .leading, spacing: isLow ? 12 : 20) {
        asked
        endings
      }
    }
  }

  private var asked: some View {
    AskedSituations(
      shared: placing.situations.contains { $0.ask == prompt } ? nil : prompt,
      situations: placing.situations,
      // The last one stays with its question once everything is in place.
      shownId: (placing.inHand ?? placing.situations.last)?.id,
      arrives: landing != nil && placing.inHand != nil,
      isLow: isLow && !isPaneSplit, icons: stage.book.icons, iconFrame: $iconFrame)
  }

  private var endings: some View {
    let size = EndingSize(
      parts: board.endings.map(\.part), isLow: isLow,
      isWide: Self.isWide(windowWidth, isPaneSplit: isPaneSplit) && !isStacked)

    return EndingsLayout(size: size, isStacked: isStacked, count: board.endings.count) { index in
      row(board.endings[index], size: size)
    }
    .task(id: landing) {
      guard landing != nil, (try? await Task.sleep(for: .seconds(Self.rightSeconds))) != nil
      else { return }
      landing = nil
    }
  }

  /// Wide enough for the endings to stand side by side, main's `sm`. A page beside another is about
  /// a phone's.
  static func isWide(_ windowWidth: CGFloat, isPaneSplit: Bool) -> Bool {
    !isPaneSplit && windowWidth >= 640
  }

  private func row(_ ending: DrawnBoard.Ending, size: EndingSize) -> some View {
    let label = fields.groups.first { $0.id == ending.groupId }?.label ?? ""
    let landed = placing.landed(in: ending.groupId)
    let isLanding = landing?.situation.groupId == ending.groupId

    return Button {
      if let situation = placing.inHand {
        landing =
          situation.groupId == ending.groupId ? Landing(situation: situation, from: iconFrame) : nil
      }
      tap(ending.groupId)
    } label: {
      EndingRow(
        label: label, landed: landed, travelsFrom: isLanding ? landing?.from : nil,
        icons: stage.book.icons,
        tone: placing.tried.contains(ending.groupId)
          ? .wrong : isLanding || (placing.inHand == nil && !landed.isEmpty) ? .right : .idle,
        why: why(at: ending.groupId), size: size,
        picture: ending.part.map {
          SmallDrawing(stage: stage, place: ending.place, part: $0, room: size.room)
        }
      )
    }
    .buttonStyle(EndingStyle())
    .disabled(placing.inHand == nil || placing.tried.contains(ending.groupId))
    .environment(\.answerArrives, true)
    .accessibilityLabel(Text(verbatim: LessonRichText.spoken(label)))
    .accessibilityValue(Text(verbatim: said(at: ending.groupId)))
    // What travels to it goes over the others.
    .zIndex(isLanding ? 1 : 0)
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

/// What's asked about is part of the page, since only an answer can be pressed. Every situation
/// keeps its room, so the answers hold still from one to the next.
private struct AskedSituations: View {
  @Environment(\.stacksContent) private var isStacked

  /// What's true of every situation, left out when each one asks it.
  let shared: String?
  let situations: [DrawnPlacing.Situation]
  let shownId: String?
  let arrives: Bool
  let isLow: Bool
  let icons: [String: LessonIcon]
  @Binding var iconFrame: CGRect?

  var body: some View {
    let besideIcon =
      isStacked
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
      : AnyLayout(HStackLayout(spacing: 12))

    VStack(alignment: .leading, spacing: isLow ? 6 : 12) {
      if let shared { LessonContextText(shared) }

      ZStack(alignment: .topLeading) {
        ForEach(situations) { situation in
          let isShown = situation.id == shownId

          VStack(alignment: .leading, spacing: isLow ? 4 : 10) {
            besideIcon {
              icon(of: situation, isShown: isShown)
              LessonRichText(situation.text)
                .typeStyle(isLow ? .snugReading : .stepHeading.weight(.regular))
                .foregroundStyle(Color(.foreground))
            }
            .accessibilityElement(children: .combine)

            QuestionTitle(text: situation.ask)
          }
          .fixedSize(horizontal: false, vertical: true)
          .opacity(isShown ? 1 : 0)
          .accessibilityHidden(!isShown)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .scrollsIntoSight(onChange: shownId)
  }

  private func icon(of situation: DrawnPlacing.Situation, isShown: Bool) -> some View {
    DrawnIcon(icon: icons[situation.icon], size: isLow ? 40 : 56)
      .settles(delay: 0.15)
      .environment(\.celebrates, isShown && arrives)
      .id(isShown)
      .padding(.leading, -2)
      .onGeometryChange(for: CGRect?.self) {
        isShown ? $0.frame(in: .global) : nil
      } action: {
        if let frame = $0 { iconFrame = frame }
      }
  }
}
