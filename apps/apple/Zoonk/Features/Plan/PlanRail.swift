import SwiftUI

/// Main's rail: the path drawn as one line through every phase's node, green as far as the learner
/// has come. Each row draws its own half above and below its node, so a phase that opens or folds
/// keeps the line whole; the first row has no half above and the last none below.
enum RailState {
  /// Behind the learner: the line is green above and below.
  case walked
  /// The learner's place: green above, gray below.
  case place
  case ahead
}

extension Color {
  /// The rail ahead of the learner, main's `surface-3`: opaque, so it shows on a sheet's glass as on
  /// the page, and two rows' halves that meet past their insets read as one line.
  fileprivate static let railAhead = Color.surface3
}

enum RailEdge {
  case start
  case end
}

/// Where the rail runs through a path: the phase that holds the learner's place, and whether it's
/// drawn at all (a phase's sheet draws no line).
struct PathRail {
  let place: Int?

  /// Main's `findPlacePhase`: the phase the learner is in, or the one with the next chapter when
  /// that comes first, so a next chapter in a later phase never draws the phase still being worked
  /// through as done.
  init(phases: [PlanPhase]) {
    let withNext = phases.first { phase in phase.chapters.contains { $0.state == .current } }
    let current = phases.first { $0.state == .current }
    place = [withNext?.index, current?.index].compactMap(\.self).min()
  }

  func state(_ phase: PlanPhase) -> RailState {
    if phase.state == .done || place.map({ phase.index < $0 }) == true {
      return .walked
    }

    return phase.index == place ? .place : .ahead
  }

  static func edge(position: Int, total: Int, continues: Bool = false) -> RailEdge? {
    if position == 0 {
      return .start
    }

    return position == total - 1 && !continues ? .end : nil
  }
}

/// Main's `PhaseNode`: a green check once done, a green ring while the learner is in it, a gray
/// ring after, and a skip mark for one the time can't reach.
struct PhaseNode: View {
  let state: PlanPhase.State

  @ScaledMetric(relativeTo: .body) private var size = 16.0

  var body: some View {
    node
      .frame(width: size, height: size)
      .markColumn()
      .accessibilityHidden(true)
  }

  @ViewBuilder private var node: some View {
    switch state {
    case .leftOut:
      Image(systemName: "forward.fill")
        .font(.system(size: size * 0.6))
        .foregroundStyle(.mutedForeground)
        .frame(width: size, height: size)
    case .done:
      Image(systemName: "checkmark")
        .font(.system(size: size * 0.55, weight: .heavy))
        .foregroundStyle(Color(.background))
        .frame(width: size, height: size)
        .background(Circle().fill(Color.success))
    case .current, .unfinished, .upcoming:
      Circle()
        .strokeBorder(state == .current ? Color.success : .railAhead, lineWidth: 2.5)
        .padding(1)
    }
  }
}

extension View {
  /// The rows of a path drawn as a rail, which no hairline crosses.
  func railPath() -> some View {
    environment(\.hidesRowSeparators, true)
  }

  /// A path row whose mark sits on the rail: the halves above and below its mark. Nil draws none.
  /// A row with no mark of its own (`hasNode` false) has the line run straight through.
  func railNode(_ state: RailState?, edge: RailEdge? = nil, hasNode: Bool = true) -> some View {
    modifier(RailNode(state: state, edge: edge, hasNode: hasNode))
  }

  /// A row folded open under a path row, such as a phase's chapters, so the line doesn't break
  /// there: it runs past the row's content, through the mark column it's indented from.
  func railBeside(_ state: RailState?) -> some View {
    modifier(RailBeside(state: state))
  }
}

/// Past a row's own vertical inset, which the line runs through to meet the next row's: a row the
/// list draws taller than its content centers it, leaving a little more.
private let railRowInset = 16.0

/// The line past its row's frame. A row that draws `DividedRows`' padding inside its frame
/// already reaches that much further, so the line stops where it does on a row padded outside.
/// Read by the line, not its row's modifier: a modifier on a group of rows reads the group's.
private struct RailReach: ViewModifier {
  @Environment(\.dividedRowPadding) private var dividedRowPadding

  func body(content: Content) -> some View {
    content.padding(.vertical, dividedRowPadding - railRowInset)
  }
}

private struct RailNode: ViewModifier {
  let state: RailState?
  let edge: RailEdge?
  let hasNode: Bool

  @Environment(\.hidesRowSeparators) private var hidesRowSeparators
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width
  /// The node's room: the halves stop at its edge, since a sheet's glass has no fill to hide them
  /// under it.
  @ScaledMetric(relativeTo: .body) private var nodeRoom = 20.0

  func body(content: Content) -> some View {
    content
      .background(alignment: .leading) {
        if let state, !isStacked {
          VStack(spacing: hasNode ? nodeRoom : 0) {
            half(edge == .start ? nil : state == .ahead ? .railAhead : .success)
            half(edge == .end ? nil : state == .walked ? .success : .railAhead)
          }
          .frame(width: markWidth)
          .modifier(RailReach())
        }
      }
      .listRowSeparator(hidesRowSeparators && state != nil ? .hidden : .automatic)
  }

  private func half(_ color: Color?) -> some View {
    Rectangle()
      .fill(color ?? .clear)
      .frame(width: 2)
      .frame(maxHeight: .infinity)
  }
}

private struct RailBeside: ViewModifier {
  let state: RailState?

  @Environment(\.hidesRowSeparators) private var hidesRowSeparators
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width

  func body(content: Content) -> some View {
    content
      .background(alignment: .leading) {
        if let state, !isStacked {
          Rectangle()
            .fill(state == .walked ? Color.success : .railAhead)
            .frame(width: 2)
            .frame(width: markWidth)
            .modifier(RailReach())
            .offset(x: -(markWidth + MarkColumnMetrics.gap))
        }
      }
      .listRowSeparator(hidesRowSeparators && state != nil ? .hidden : .automatic)
  }
}
