import SwiftUI

extension ActivityRenderer {
  static let mapExplorer = ActivityRenderer(
    template: RegionFields.template,
    grade: { content, answer in
      (try? content.fields(as: RegionFields.self))?.matches(answer) == true
    },
    canDraw: { (fields: MapExplorerFields) in
      if let target = fields.target {
        let names = RegionFields.names(fields.baseMapId)
        return target.ids.allSatisfy { names[$0] != nil }
      }
      return fields.hasPlaces
    },
    explain: { (checked: ActivityChecked, fields: MapExplorerFields) in
      guard let target = fields.target, !checked.isCorrect || target.legend != nil else {
        return nil
      }
      return AnyView(
        RegionResult(
          baseMapId: fields.baseMapId, target: target, picked: checked.answer?.ids ?? []))
    },
    // The clues come first: a question about them waits until every one was read.
    question: { fields, _, work in
      fields.target == nil && work.value(MapExplorerFields.askedKey) != true ? .filling : .ready
    },
    canvas: { context, fields in
      if let target = fields.target {
        RegionPractice(context: context, baseMapId: fields.baseMapId, target: target)
      } else {
        MapExplorerDrawing(baseMap: context.baseMap) { map, places in
          MapExplorerCanvas(
            context: context, fields: fields, map: map, places: places,
            question: {
              switch context.check {
              case .choice(let question, _, _, _): return question
              case .numeric(let question, _, _, _, _, _, _): return question
              default: return ""
              }
            }(),
            references: {
              let checkReferences =
                switch context.check {
                case .choice(let question, let options, _, _):
                  ([question] + options.map(\.text)).joined(separator: " ")
                case .numeric(let question, _, _, _, _, _, _): question
                default: ""
                }
              return ([checkReferences] + fields.places.map(\.label)).joined(separator: " ")
            }())
        }
      }
    })
}

/// What stands in for a map while its drawing isn't here: the wait, or a way to ask for it again.
struct BaseMapLoad: View {
  let resource: Resource<BaseMapGeometry>

  var body: some View {
    switch resource.state {
    case .loading, .idle:
      ProgressView()
    case .failed, .empty:
      PageLoadFailure(inBar: false) {
        Label {
          Text("This page didn’t load", tableName: "Progress")
        } icon: {
          Image(systemName: "exclamationmark.triangle")
        }
      } description: {
        Text("Check your connection and try again.", tableName: "Progress")
      } retry: {
        await resource.refresh()
      }
    case .loaded:
      EmptyView()
    }
  }
}

/// The step's map once its drawing is in (the lesson's load waits for it). A step without its places
/// has nothing to load again, so a line says to go on.
private struct MapExplorerDrawing<Content: View>: View {
  let baseMap: ActivityBaseMap?
  @ViewBuilder let content: (BaseMapGeometry, [ActivityBaseMap.Place]) -> Content

  @Environment(BaseMapStore.self) private var maps: BaseMapStore?
  @ActivityState(MapExplorerFields.askedKey) private var isAsked = false

  var body: some View {
    if let baseMap, let resource = maps?.map(baseMap.baseMapId) {
      Group {
        if let map = resource.value {
          content(map, baseMap.places)
        } else {
          BaseMapLoad(resource: resource)
        }
      }.loads([resource], refreshable: false)
    } else {
      Text(
        "This map can’t be shown. Continue to the next screen.", tableName: "Activities"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
      // With no clue to read, the question can't wait for them.
      .onAppear { isAsked = true }
    }
  }
}

struct MapExplorerFields: Decodable, Hashable, Sendable {
  struct Place: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let label: String
    let reveals: String
  }

  let baseMapId: String
  let places: [Place]
  let target: RegionFields.Target?

  var hasPlaces: Bool { !places.isEmpty }

  /// Whether every clue was read, so the question about them is asked.
  static let askedKey = "isAsked"
}

private struct MapExplorerCanvas: View {
  let context: ActivityCanvasContext
  let fields: MapExplorerFields
  let map: BaseMapGeometry
  let places: [ActivityBaseMap.Place]
  let question: String
  let references: String

  @ActivityState("selectedId") private var selectedId: String? = nil
  @ActivityState("visited") private var visited: [String] = []
  @ActivityState(MapExplorerFields.askedKey) private var isAsked = false

  private static let pinSpacing = 40.0

  var body: some View {
    let selected = fields.places.firstIndex { $0.id == selectedId }

    VStack(alignment: .leading, spacing: 10) {
      let layout = ExplorerMapLayout(map: map, points: points)
      layout {
        GeometryReader { proxy in
          drawing(frame: layout.frame(width: proxy.size.width))
        }
      }
      .padding(.horizontal, -16)

      if !map.legend.isEmpty {
        FlowLayout(spacing: 12) {
          ForEach(map.legend, id: \.key) { item in
            Label {
              MapWords.label(key: item.key, text: item.key)
            } icon: {
              RoundedRectangle(cornerRadius: 2)
                .fill(item.tone.fill)
                .strokeBorder(.border)
                .frame(width: 12, height: 12)
            }
          }
        }
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
      }

      if let note = MapWords.note(fields.baseMapId) {
        ActivityCaption(note)
      }
    }
    .toolAction(
      isSearching
        ? .init(
          title: LocalizedStringResource("Continue", table: "Player"),
          isDisabled: visited.count < fields.places.count) : nil
    ) {
      selectedId = nil
      isAsked = true
    }
    .toolSaid(context.missed || context.phase.isChecked ? nil : selected.map(clue))
  }

  private var isSearching: Bool {
    context.phase == .answering && !isAsked && context.answer == nil
  }

  private func clue(_ index: Int) -> ToolInBar.Said {
    let place = fields.places[index]
    return .init(
      tone: .neutral,
      word: String(
        localized: "\(index + 1). \(place.label)", table: "Activities",
        comment: "[numbered-label] A map place's number, then its name"),
      text: place.reveals)
  }

  private var points: [CGPoint] {
    fields.places.compactMap { place in
      places.first { $0.id == place.id }.map { CGPoint(x: $0.x, y: $0.y) }
    }
  }

  private func drawing(frame: BaseMapFrame) -> some View {
    let width = frame.size.width
    let height = frame.size.height
    let pins = fields.places.enumerated().compactMap { index, place in
      places.first { $0.id == place.id }.map { spot in
        (
          index: index, place: place,
          spot: frame.point(CGPoint(x: spot.x, y: spot.y))
        )
      }
    }
    let shown = MapViewport.spread(
      pins.map(\.spot), distance: Self.pinSpacing, in: CGSize(width: width, height: height))

    let naming = MapNaming(
      map: map, frame: frame, question: question, references: references,
      pins: zip(pins.map(\.spot), shown).map { (spot: $0, shown: $1) })

    return ZStack(alignment: .topLeading) {
      MapShapes(naming: naming)
        .accessibilityElement()
        .accessibilityLabel(textAlternative)

      ForEach(Array(pins.enumerated()), id: \.element.place.id) { order, pin in
        self.pin(pin.place, number: pin.index + 1)
          .position(shown[order])
      }
      MapLabels(naming: naming)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    .frame(width: width, height: height)
    .background(map.sphere == nil ? BaseMapGeometry.Tone.water : .clear)
    .clipShape(.rect(cornerRadius: Radius.xl))
  }

  private var textAlternative: Text {
    let places = fields.places.enumerated().map { "\($0.offset + 1). \($0.element.label)" }
      .joined(separator: ", ")

    return Text(
      "\(MapWords.name(fields.baseMapId)) with \(fields.places.count) places to explore: \(places).",
      tableName: "Activities",
      comment: "VoiceOver: a map activity's map, its number of places, then each place")
  }

  private func pin(_ place: MapExplorerFields.Place, number: Int) -> some View {
    let isSelected = selectedId == place.id
    let isVisited = visited.contains(place.id)

    return Button {
      selectedId = place.id

      if !isVisited {
        visited.append(place.id)
      }
    } label: {
      Text(number, format: .number)
        .typeStyle(mapPinNumberStyle)
        .foregroundStyle(isSelected ? Color(.systemBackground) : BaseMapGeometry.Tone.pin)
        .frame(width: 32, height: 32)
        .background(
          isSelected
            ? BaseMapGeometry.Tone.pin
            : isVisited ? BaseMapGeometry.Tone.groupA.fill : Color(.systemBackground),
          in: .circle
        )
        .background(Color(.systemBackground), in: .circle)
        .overlay { Circle().strokeBorder(BaseMapGeometry.Tone.pin, lineWidth: 2) }
        .shadow(radius: 2, y: 1)
        .frame(width: 44, height: 44)
        .contentShape(.circle)
    }
    .buttonStyle(.plain)
    .modifier(PickKey(index: number - 1))
    .accessibilityLabel(
      Text(
        "\(number). \(place.label)", tableName: "Activities",
        comment: "[numbered-label] VoiceOver: a numbered place on a map")
    )
    .accessibilityAddTraits(isSelected ? .isSelected : [])
  }
}

private struct ExplorerMapLayout: Layout {
  let map: BaseMapGeometry
  let points: [CGPoint]

  func frame(width: Double) -> BaseMapFrame {
    let crop = BaseMapFit.fit(
      map: map.size, maxAspect: 440 / width, maxZoom: map.maxZoom, points: points,
      minAspect: map.streets.isEmpty ? nil : BaseMapFit.maxAspect)
    return BaseMapFrame(crop: crop, width: width)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let width = proposal.width, width.isFinite, width > 0 else { return .zero }
    return frame(width: width).size
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(bounds.size))
  }
}

private struct MapShapes: View {
  let naming: MapNaming

  var body: some View {
    Canvas { context, size in
      let map = naming.map
      let stray = naming.strayRegions(naming.layout(in: context, size: size).spots)
      let painter = BaseMapPainter(map: map, transform: naming.transform)

      painter.paint(
        in: context, sphere: BaseMapGeometry.Tone.water, border: .vizGrid, borderWidth: 0.75
      ) { region in
        stray.contains(region.id) ? nil : region.tone.fill
      }

      for street in map.streets {
        context.stroke(
          painter.path(street.path), with: .color(Color(.systemBackground)),
          style: StrokeStyle(lineWidth: 9, lineCap: .round, lineJoin: .round))
      }

      for inset in map.insets {
        context.stroke(
          Path(inset.rect).applying(naming.transform), with: .color(Color.vizGrid), lineWidth: 1)
      }

      for pin in naming.pins {
        if pin.spot != pin.shown {
          var line = Path()
          line.move(to: pin.spot)
          line.addLine(to: pin.shown)
          context.stroke(line, with: .color(BaseMapGeometry.Tone.pin), lineWidth: 1.5)
        }

        context.fill(
          Path(ellipseIn: CGRect(x: pin.spot.x - 3.5, y: pin.spot.y - 3.5, width: 7, height: 7)),
          with: .color(BaseMapGeometry.Tone.pin))
      }
    }
  }
}

/// Where the map's names go, measured as the labels draw them. The shapes read it too, to leave
/// out the stray regions.
private struct MapNaming {
  let map: BaseMapGeometry
  let frame: BaseMapFrame
  let question: String
  let references: String
  let pins: [(spot: CGPoint, shown: CGPoint)]

  var transform: CGAffineTransform { frame.transform }

  func layout(in context: GraphicsContext, size: CGSize) -> (
    texts: [Text], spots: [MapViewport.Placement?]
  ) {
    let transform = self.transform
    let painter = BaseMapPainter(map: map, transform: transform)
    let texts = map.labels.map { label in
      MapWords.label(key: label.key, text: label.text).font(
        (label.kind == .street ? TypeStyle.meta.weight(.medium) : .meta.weight(.semibold)).font(
          in: context.environment))
    }
    let streetPaths = map.streets.map { streetPositions(painter.path($0.path)) }
    let labels = map.labels.enumerated().map { index, label in
      let positions = map.streets.firstIndex { $0.name == label.text }.map { streetPaths[$0] }
      return MapViewport.Label(
        center: CGPoint(x: label.x, y: label.y).applying(transform),
        size: context.resolve(texts[index]).measure(
          in: CGSize(width: CGFloat.infinity, height: CGFloat.infinity)), angle: label.angle,
        street: label.kind == .street,
        priority: MapViewport.isNamed(
          references: references, source: label.text,
          text: String(
            localized: String.LocalizationValue(label.text), table: "Activities",
            locale: context.environment.locale)),
        positions: positions,
        question: MapViewport.isNamed(
          references: question, source: label.text,
          text: String(
            localized: String.LocalizationValue(label.text), table: "Activities",
            locale: context.environment.locale))
      )
    }
    let spots = MapViewport.placeLabels(
      labels, pins: pins.map(\.shown), frame: size, streets: streetPaths)
    return (texts, spots)
  }

  func strayRegions(_ spots: [MapViewport.Placement?]) -> Set<String> {
    MapViewport.strayRegions(
      map.regions, labels: map.labels, legendTones: Set(map.legend.map(\.tone)), spots: spots)
  }
}

private struct MapLabels: View {
  let naming: MapNaming

  var body: some View {
    Canvas { context, size in
      let map = naming.map
      let (texts, spots) = naming.layout(in: context, size: size)
      for (index, label) in map.labels.enumerated() {
        guard let point = spots[index] else { continue }
        let text = texts[index]
        var labelContext = context
        labelContext.translateBy(x: point.x, y: point.y)
        labelContext.rotate(by: .degrees(label.angle))
        labelContext.scaleBy(x: point.scale, y: point.scale)

        for offset in [
          CGSize(width: 1.5, height: 0), CGSize(width: -1.5, height: 0),
          CGSize(width: 0, height: 1.5),
          CGSize(width: 0, height: -1.5),
        ] {
          labelContext.draw(
            text.foregroundStyle(Color(.systemBackground)),
            at: CGPoint(x: offset.width, y: offset.height))
        }

        labelContext.draw(
          text.foregroundStyle(
            label.kind == .street ? Color.mutedForeground : Color(.foreground).opacity(0.75)),
          at: .zero)
      }

    }
  }
}

extension BaseMapGeometry.Tone {
  static var pin: Color { .vizAccent }
  static var water: Color { .vizSecondarySoft }

  var fill: Color {
    switch self {
    case .context: Color.muted
    case .focus: Color(.systemBackground)
    case .groupA: .vizAccentSoft
    case .groupB: .vizHighlightSoft
    case .groupC: .vizSecondarySoft
    }
  }
}

private func streetPositions(_ path: Path) -> [CGPoint] {
  var start: CGPoint?
  path.cgPath.applyWithBlock { pointer in
    let element = pointer.pointee
    if start == nil, element.type == .moveToPoint { start = element.points.pointee }
  }
  let bounds = path.boundingRect
  let steps = max(1, Int(ceil((bounds.width + bounds.height) / MapViewport.streetSampleStep)))
  let rest = (1...steps).compactMap {
    path.trimmedPath(from: 0, to: CGFloat($0) / CGFloat(steps)).currentPoint
  }
  return [start].compactMap { $0 } + rest
}

private enum MapWords {
  static func name(_ id: String) -> Text {
    switch id {
    case "africa": Text("Map of Africa", tableName: "Activities")
    case "americas":
      Text("Map of the Americas", tableName: "Activities")
    case "asia": Text("Map of Asia", tableName: "Activities")
    case "brazil-regions":
      Text("Map of Brazil by region", tableName: "Activities")
    case "brazil-states":
      Text("Map of Brazil by state", tableName: "Activities")
    case "europe": Text("Map of Europe", tableName: "Activities")
    case "europe-1914":
      Text("Map of Europe in 1914", tableName: "Activities")
    case "london-1854":
      Text("Map of Soho, London, in 1854", tableName: "Activities")
    case "roman-empire-117":
      Text(
        "Map of the Roman Empire in 117 CE", tableName: "Activities",
        comment:
          "A map's name: the Roman Empire in the year 117 AD.")
    case "usa-states":
      Text(
        "Map of the United States by state", tableName: "Activities")
    case "world-continents":
      Text("World map of the continents", tableName: "Activities")
    default: Text("World map", tableName: "Activities")
    }
  }

  static func note(_ id: String) -> Text? {
    switch id {
    case "europe-1914", "roman-empire-117":
      Text("Borders are simplified.", tableName: "Activities")
    case "london-1854":
      Text(
        "Simplified street plan, after John Snow’s 1854 map.", tableName: "Activities")
    default: nil
    }
  }

  static func label(key: String?, text: String) -> Text {
    switch key {
    case "africa":
      Text(
        "Africa", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "antarctica":
      Text(
        "Antarctica", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "asia":
      Text(
        "Asia", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "austriaHungary":
      Text(
        "Austria-Hungary", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "europe":
      Text(
        "Europe", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "france":
      Text(
        "France", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "germanEmpire":
      Text(
        "German Empire", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "italy":
      Text(
        "Italy", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "northAmerica":
      Text(
        "North America", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "oceania":
      Text(
        "Oceania", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "ottomanEmpire":
      Text(
        "Ottoman Empire", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "parthianEmpire":
      Text(
        "Parthian Empire", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "romanEmpire":
      Text(
        "Roman Empire", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "russianEmpire":
      Text(
        "Russian Empire", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "serbia":
      Text(
        "Serbia", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "southAmerica":
      Text(
        "South America", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "spain":
      Text(
        "Spain", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    case "tripleAlliance":
      Text(
        "Triple Alliance", tableName: "Activities",
        comment:
          "A historical alliance on a map of Europe in 1914: use its usual name in your language.")
    case "tripleEntente":
      Text(
        "Triple Entente", tableName: "Activities",
        comment:
          "A historical alliance on a map of Europe in 1914: use its usual name in your language.")
    case "unitedKingdom":
      Text(
        "United Kingdom", tableName: "Activities",
        comment:
          "A place labeled on a map: use its usual name in your language.")
    default: Text(verbatim: text)
    }
  }
}

private let mapPinNumberStyle = TypeStyle.body.weight(.semibold).monospaced()
