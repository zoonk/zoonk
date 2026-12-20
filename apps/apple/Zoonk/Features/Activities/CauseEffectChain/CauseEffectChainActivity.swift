import SwiftUI

extension ActivityRenderer {
  static let causeEffectChain = ActivityRenderer(
    template: "causeEffectChain",
    grade: ActivityExpectedAnswer.grader(CauseEffectFields.self) { .links($0.expected) },
    explain: { (checked: ActivityChecked, fields: CauseEffectFields) in
      guard case .interaction = checked.content.check else { return nil }
      return AnyView(CauseEffectExplain(fields: fields, learnerLinks: checked.answer?.links ?? []))
    },
    canvas: { context, fields in
      CauseEffectCanvas(fields: fields, context: context)
    }
  )
}

struct CauseEffectFields: Decodable, Hashable, Sendable {
  struct Link: Decodable, Hashable, Sendable {
    let from: String
    let to: String
    let why: String
  }

  enum LinkState {
    case made, correct, incorrect, missed
  }

  struct ShownLink: Hashable {
    let link: ActivityExpectedAnswer.Link
    let state: LinkState
  }

  struct Node: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let label: String
    let year: Int?
  }

  let links: [Link]
  let nodes: [Node]

  /// Top to bottom in time when every node has a date, so causes tend to sit above their effects
  /// without giving away which links exist; otherwise in the writer's order.
  var orderedNodes: [Node] {
    nodes.allSatisfy { $0.year != nil } ? nodes.sorted { ($0.year ?? 0) < ($1.year ?? 0) } : nodes
  }

  var expected: [ActivityExpectedAnswer.Link] {
    links.map { ActivityExpectedAnswer.Link(from: $0.from, to: $0.to) }
  }

  func label(_ id: String) -> String {
    nodes.first { $0.id == id }?.label ?? id
  }

  /// Nil shows the lesson's chain: while exploring, and on a checked screen whose answer doesn't
  /// hold the learner's links (a choice check, or one from an earlier sitting).
  static func learnerLinks(answer: ActivityAnswer?, phase: ActivityPhase)
    -> [ActivityExpectedAnswer.Link]?
  {
    if let links = answer?.links {
      return links
    }

    return phase == .answering ? [] : nil
  }

  /// The lesson's chain shows ungraded. A guided chain keeps only real links, so they show as right.
  /// A checked chain marks the learner's links where they are and adds the ones missed under them.
  func shownLinks(learnerLinks: [ActivityExpectedAnswer.Link]?, isChecked: Bool, isGuided: Bool)
    -> [ShownLink]
  {
    guard let learnerLinks else {
      return expected.map { ShownLink(link: $0, state: .made) }
    }

    if isChecked, !isGuided {
      return compared(learnerLinks)
    }

    return learnerLinks.map { ShownLink(link: $0, state: isGuided ? .correct : .made) }
  }

  /// Main's `drawsHead`: arrows into one card that look alike end at one point, so only the last
  /// of them draws the head.
  static func drawsHead(_ shown: [ShownLink]) -> [Bool] {
    shown.indices.map { index in
      !shown[(index + 1)...].contains {
        $0.link.to == shown[index].link.to && $0.state == shown[index].state
      }
    }
  }

  /// Main's `compareLinks`: the learner's links, right or not, then the ones they missed.
  func compared(_ learnerLinks: [ActivityExpectedAnswer.Link]) -> [ShownLink] {
    learnerLinks.map { ShownLink(link: $0, state: expected.contains($0) ? .correct : .incorrect) }
      + expected.filter { !learnerLinks.contains($0) }.map { ShownLink(link: $0, state: .missed) }
  }
}

private struct CauseEffectCanvas: View {
  private typealias Link = ActivityExpectedAnswer.Link

  let fields: CauseEffectFields
  let context: ActivityCanvasContext

  @ActivityState private var learnerLinks: [Link]?
  @ActivityState("causeId") private var causeId: String? = nil
  @ActivityState("refusal") private var refusal: String? = nil
  @State private var targetedId: String?

  init(fields: CauseEffectFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    _learnerLinks = ActivityState(
      wrappedValue: CauseEffectFields.learnerLinks(answer: context.answer, phase: context.phase),
      "learnerLinks")
  }

  private var links: [Link] { learnerLinks ?? [] }

  private var isExploring: Bool { context.phase == .explore }
  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  /// A choice check guides: only real links are kept, each confirmed with its why.
  private var isGuided: Bool {
    if case .choice = context.check { !isExploring } else { false }
  }

  private var isLocked: Bool { isChecked || isExploring }

  var body: some View {
    let shown = fields.shownLinks(
      learnerLinks: learnerLinks, isChecked: isChecked, isGuided: isGuided)

    VStack(alignment: .leading, spacing: 12) {
      if learnerLinks != nil, case .interaction = context.check {
        ActivityCaption(
          Text(
            "\(links.count) of \(fields.links.count) links", tableName: "Activities",
            comment: "How many cause-effect links the learner made, of how many there are")
        )
        .frame(maxWidth: .infinity, alignment: .trailing)
      }

      VStack(spacing: 8) {
        ForEach(fields.orderedNodes) { node in
          nodeCard(node)
            .anchorPreference(key: CauseEffectCardBounds.self, value: .bounds) { [node.id: $0] }
        }
      }
      .padding(.leading, CauseEffectArcs.gutter)
      .overlayPreferenceValue(CauseEffectCardBounds.self) { cards in
        GeometryReader { geometry in
          CauseEffectArcs(
            shown: shown.filter { $0.state != .incorrect },
            centers: cards.mapValues { geometry[$0].midY },
            order: fields.orderedNodes.map(\.id))
        }
      }

      // The rows share the cards' edge; the arrows keep the room before it.
      VStack(alignment: .leading, spacing: 12) {
        // A missed link is drawn dashed on the chain, and Explain names it.
        linkList(shown.filter { $0.state != .missed })

        // Checked, the cards lock, so the refusal goes and keeps its room.
        if let refusal {
          LessonRichText(refusal)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .opacity(isChecked ? 0 : 1)
            .accessibilityHidden(true)
        }
      }
      .padding(.leading, CauseEffectArcs.gutter)
    }
  }

  private func nodeCard(_ node: CauseEffectFields.Node) -> some View {
    let isCause = causeId == node.id
    let isCandidate = causeId != nil && !isCause

    return Button {
      press(node.id)
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        if node.year != nil || isCause {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            if let year = node.year {
              Text(year, format: .number.grouping(.never))
                .typeStyle(.meta.monospacedDigit())
                .foregroundStyle(.mutedForeground)
            }

            if isCause {
              Text("Cause", tableName: "Activities", comment: "Marks the event picked as a cause")
                .typeStyle(.meta.weight(.semibold))
                .foregroundStyle(.vizHighlightText)
                .accessibilityHidden(true)
            }
          }
        }
        LessonRichText(node.label)
          .typeStyle(.rowTitle)
      }
    }
    .buttonStyle(
      ChainCardStyle(
        mark: isCause ? .cause : targetedId == node.id ? .target : isCandidate ? .candidate : .plain
      )
    )
    .disabled(isLocked)
    .draggable(ActivityDragItem(id: node.id))
    .dropDestination(for: ActivityDragItem.self) { dropped, _ in
      guard !isLocked, let from = dropped.first?.id, from != node.id,
        fields.nodes.contains(where: { $0.id == from })
      else {
        return false
      }

      causeId = nil
      link(from: from, to: node.id)
      return true
    } isTargeted: { isTargeted in
      targetedId = isTargeted ? node.id : (targetedId == node.id ? nil : targetedId)
    }
    .accessibilityAddTraits(isCause ? .isSelected : [])
    .accessibilityHint(
      isCandidate
        ? Text(
          "Links it as what the picked cause led to.", tableName: "Activities",
          comment: "VoiceOver hint on an event while a cause is picked")
        : Text(verbatim: "")
    )
    .accessibilityActions {
      if !isLocked {
        ForEach(fields.orderedNodes.filter { $0.id != node.id }) { effect in
          Button {
            link(from: node.id, to: effect.id)
          } label: {
            Text(
              "Led to \(LessonRichText.spoken(effect.label))", tableName: "Activities",
              comment: "VoiceOver action that links this cause to an effect")
          }
        }
      }
    }
  }

  private func press(_ id: String) {
    refusal = nil

    guard let cause = causeId else {
      causeId = id
      say(
        String(
          localized: "\(fields.label(id)) picked. Now pick what it led to.", table: "Activities"))
      return
    }

    causeId = nil

    if cause != id {
      link(from: cause, to: id)
    }
  }

  private func link(from: String, to: String) {
    let link = Link(from: from, to: to)
    let cause = fields.label(from)
    let effect = fields.label(to)
    refusal = nil

    if isGuided, !fields.expected.contains(link) {
      let line = String(
        localized: "\(cause) didn’t lead straight to \(effect) here. Try another link.",
        table: "Activities")
      refusal = line
      say(line)
      return
    }

    let isRemoving = links.contains(link) && !isGuided
    var next = links

    if isRemoving {
      next.removeAll { $0 == link }
    } else if !next.contains(link) {
      next.append(link)
    }

    learnerLinks = next

    if case .interaction = context.check {
      context.setAnswer(next.isEmpty ? nil : .links(next))
    }

    say(
      isRemoving
        ? String(
          localized: "Removed: \(cause) led to \(effect).", table: "Activities")
        : String(
          localized: "Linked: \(cause) led to \(effect).", table: "Activities"))
  }

  private func say(_ line: String) {
    announcePolitely(LessonRichText.spoken(line))
  }

  @ViewBuilder
  private func linkList(_ shown: [CauseEffectFields.ShownLink]) -> some View {
    if !shown.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        ForEach(shown, id: \.link) { item in
          linkRow(item.link, state: item.state)
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(
        learnerLinks == nil
          ? Text(
            "How they connect", tableName: "Activities",
            comment:
              "Names the list of an explained cause-and-effect chain's links, which the lesson drew."
          )
          : Text(
            "Your links", tableName: "Activities"))
    }
  }

  private func linkRow(_ link: Link, state: CauseEffectFields.LinkState) -> some View {
    let why = fields.links.first { $0.from == link.from && $0.to == link.to }?.why
    // A checked chain of the learner's own says why in Explain, so its rows keep their size.
    let isOwnChecked = isChecked && !isGuided && learnerLinks != nil
    let showsWhy = (isGuided || isLocked) && state != .incorrect && !isOwnChecked

    return HStack(alignment: .firstTextBaseline, spacing: 8) {
      VStack(alignment: .leading, spacing: 2) {
        CauseEffectLinkLine(cause: fields.label(link.from), effect: fields.label(link.to))
          .typeWeight(.medium)

        if showsWhy, let why {
          LessonRichText(why)
            .foregroundStyle(.mutedForeground)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      // A link's one arrow is in its words; its mark after Check sits at the row's end, as main's,
      // in the room the remove button had.
      ZStack {
        switch state {
        case .correct:
          Image(systemName: "checkmark").foregroundStyle(Color.successText)
            .accessibilityLabel(ActivityTileMark.right.verdict ?? Text(verbatim: ""))
        case .incorrect:
          Image(systemName: "xmark").foregroundStyle(Color.destructiveText)
            .accessibilityLabel(ActivityTileMark.wrong.verdict ?? Text(verbatim: ""))
        case .missed, .made:
          EmptyView()
        }

        if !isLocked, !isGuided {
          Button {
            self.link(from: link.from, to: link.to)
          } label: {
            Label {
              Text(
                "Remove the link from \(LessonRichText.spoken(fields.label(link.from))) to \(LessonRichText.spoken(fields.label(link.to)))",
                tableName: "Activities")
            } icon: {
              Image(systemName: "xmark.circle.fill")
            }
            .labelStyle(.iconOnly)
          }
          .buttonStyle(.borderless)
          .foregroundStyle(.mutedForeground)
        } else if !isGuided, learnerLinks != nil {
          Image(systemName: "xmark.circle.fill").hidden()
        }
      }
    }
    .typeStyle(.note)
    .padding(12)
    .modifier(LinkRowGround(state: state))
    .accessibilityElement(children: .contain)
  }
}

/// A right link, checked or kept by a guided chain, wears the right ring and a wrong one the wrong
/// ring; a link not yet checked sits on the board's box. A missed link has no row.
private struct LinkRowGround: ViewModifier {
  let state: CauseEffectFields.LinkState

  func body(content: Content) -> some View {
    switch state {
    case .made, .missed:
      content.activityBox(cornerRadius: Radius.xl)
    case .correct:
      content.answerSurface(.right)
    case .incorrect:
      content.answerSurface(.wrong)
    }
  }
}

/// Main's chain card: a box on the board; the picked cause rings in the highlight, the cards it
/// can lead to go dashed, and one a cause is dragged over takes the highlight line.
private struct ChainCardStyle: ButtonStyle {
  enum Mark {
    case plain, cause, candidate, target
  }

  let mark: Mark

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    configuration.label
      .frame(maxWidth: .infinity, alignment: .leading)
      .multilineTextAlignment(.leading)
      .foregroundStyle(Color(.foreground))
      .padding(.horizontal, 12)
      .padding(.vertical, 10)
      .frame(minHeight: 44)
      .background(
        configuration.isPressed && mark == .plain ? Color.muted.opacity(0.6) : .boxBackground,
        in: shape
      )
      .background {
        if mark == .cause {
          shape.stroke(Color.vizHighlight.opacity(0.3), lineWidth: 4)
        }
      }
      .overlay(
        shape.strokeBorder(
          mark == .cause || mark == .target ? Color.vizHighlight : .border,
          style: StrokeStyle(lineWidth: 1, dash: mark == .candidate ? [3, 3] : []))
      )
      .contentShape(shape)
  }
}

private struct CauseEffectCardBounds: PreferenceKey {
  static var defaultValue: [String: Anchor<CGRect>] { [:] }

  static func reduce(
    value: inout [String: Anchor<CGRect>], nextValue: () -> [String: Anchor<CGRect>]
  ) {
    value.merge(nextValue()) { $1 }
  }
}

/// Main's arcs: in the gutter before the cards, from each cause's card to its effect's, bowing
/// further out the more cards they pass, with an arrowhead at the effect. Decoration: the rows say
/// each link.
private struct CauseEffectArcs: View {
  static let gutter: CGFloat = 48

  private static let endOffset: CGFloat = 5
  private static let stroke: CGFloat = 2.5
  /// How far main's arrowhead reaches past the line's end, so its tip stops at the card.
  private static let headReach: CGFloat = 2.25

  let shown: [CauseEffectFields.ShownLink]
  let centers: [String: CGFloat]
  let order: [String]

  var body: some View {
    Canvas { context, _ in
      let heads = CauseEffectFields.drawsHead(shown)

      for (index, item) in shown.enumerated() {
        guard let from = centers[item.link.from], let to = centers[item.link.to] else {
          continue
        }

        let span = abs(
          (order.firstIndex(of: item.link.to) ?? 0) - (order.firstIndex(of: item.link.from) ?? 0))
        let isDashed = item.state == .missed
        let ink = GraphicsContext.Shading.color(color(item.state))

        context.stroke(
          arc(from: from - Self.endOffset, to: to + Self.endOffset, span: span), with: ink,
          style: StrokeStyle(lineWidth: Self.stroke, lineCap: .round, dash: isDashed ? [5, 5] : []))

        if heads[index] {
          context.stroke(
            head(at: to + Self.endOffset), with: ink,
            style: StrokeStyle(lineWidth: Self.stroke, lineCap: .round, lineJoin: .round))
        }
      }
    }
    .frame(width: Self.gutter)
    .flipsForRightToLeftLayoutDirection(true)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func arc(from: CGFloat, to: CGFloat, span: Int) -> Path {
    let depth = min(14 + 7 * CGFloat(max(span - 1, 0)), Self.gutter - 2)
    let bend = Self.gutter - depth

    var path = Path()
    path.move(to: CGPoint(x: Self.gutter, y: from))
    path.addCurve(
      to: CGPoint(x: Self.gutter - Self.headReach, y: to),
      control1: CGPoint(x: bend, y: from), control2: CGPoint(x: bend, y: to))
    return path
  }

  /// Main's marker: a chevron whose point sits one point past the line's end.
  private func head(at y: CGFloat) -> Path {
    let end = Self.gutter - Self.headReach

    var path = Path()
    path.move(to: CGPoint(x: end - 7, y: y - 4))
    path.addLine(to: CGPoint(x: end + 1, y: y))
    path.addLine(to: CGPoint(x: end - 7, y: y + 4))
    return path
  }

  private func color(_ state: CauseEffectFields.LinkState) -> Color {
    switch state {
    case .made: Color(.foreground)
    case .correct: .successText
    case .incorrect: .destructiveText
    case .missed: Color.successText.opacity(0.7)
    }
  }
}

/// Main's link: the cause, then the arrow with its effect, which wrap to the next line together.
/// Read as "cause led to effect".
private struct CauseEffectLinkLine: View {
  let cause: String
  let effect: String

  var body: some View {
    FlowLayout(spacing: 6, alignment: .firstTextBaseline, rowSpacing: 0) {
      LessonRichText(cause)

      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Image(systemName: "arrow.forward")
          .imageScale(.small)
          .foregroundStyle(.mutedForeground)
        LessonRichText(effect)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "\(LessonRichText.spoken(cause)) led to \(LessonRichText.spoken(effect))",
        tableName: "Activities", comment: "VoiceOver: one cause-effect link"))
  }
}

/// Main's `CauseEffectChainExplain`: why each link of the story holds, the ones the learner missed
/// named, and the links that aren't in it.
private struct CauseEffectExplain: View {
  let fields: CauseEffectFields
  let learnerLinks: [ActivityExpectedAnswer.Link]

  var body: some View {
    ActivityExplainLines {
      ForEach(fields.compared(learnerLinks), id: \.link) { item in
        let link = item.link
        let why = fields.links.first { $0.from == link.from && $0.to == link.to }?.why

        ActivityExplainLine {
          CauseEffectLinkLine(cause: fields.label(link.from), effect: fields.label(link.to))
        } note: {
          if item.state == .incorrect {
            Text(
              "Not a link in this story", tableName: "Activities",
              comment:
                "Marks a cause-and-effect link the learner made that isn't part of the story.")
          } else {
            VStack(alignment: .leading, spacing: 2) {
              if item.state == .missed {
                Text(
                  "Missed link", tableName: "Activities"
                )
                .typeStyle(.meta)
                .foregroundStyle(Color(.foreground))
              }

              if let why {
                LessonRichText(why)
              }
            }
          }
        }
      }
    }
  }
}
