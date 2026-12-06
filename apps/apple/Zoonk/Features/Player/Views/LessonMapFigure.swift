import SwiftUI

/// A thematic map in a lesson or a question, main's `MapVisualView`. Each listed region takes its
/// class's color and the legend reads lowest first. A region tap shows its value; a legend tap
/// leaves that class alone in color, with its regions spoken inline and listed when enlarged.
/// In a question a tall map sits beside its legend so the options stay in view. Without its drawing the legend lists every class's regions.
struct LessonMapFigure: View {
  let map: LessonMapVisual
  var isQuestion = false

  @Environment(BaseMapStore.self) private var maps: BaseMapStore?
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @State private var selection: LessonMapSelection?
  @State private var isEnlarged = false

  var body: some View {
    let model = LessonMapModel(map: map)
    let geometry = maps?.map(map.baseMapId).value

    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .top, spacing: 12) {
        Text(map.title)
          .typeStyle(.body.weight(.semibold))
          .balancedLines()
          .frame(maxWidth: .infinity, alignment: .leading)

        if geometry != nil {
          enlargeButton
        }
      }

      if let geometry {
        let crop = model.crop(in: geometry)

        if isQuestion, model.isTall(crop), !dynamicTypeSize.isAccessibilitySize {
          MapBesideLegend {
            drawing(geometry, crop: crop, model: model)
            LessonMapLegend(
              model: model, selection: $selection, isColumn: true, describesRegions: true)
          }
        } else {
          drawing(geometry, crop: crop, model: model)
          LessonMapLegend(
            model: model, selection: $selection, isColumn: false, describesRegions: true)
        }

        if case .region = selection {
          LessonMapDetail(model: model, selection: selection)
        }
      } else {
        LessonMapClassList(model: model)
      }

      if let source = map.source {
        LessonChartSource(source: source)
      }
    }
    .fullScreenCover(isPresented: $isEnlarged) {
      if let geometry {
        LessonMapEnlarged(model: model, geometry: geometry, selection: $selection)
          .zoonkStyles()
      }
    }
  }

  private var enlargeButton: some View {
    Button {
      isEnlarged = true
    } label: {
      Label {
        Text("Enlarge map", tableName: "Player", comment: "Opens a lesson's map full screen")
      } icon: {
        Image(systemName: "arrow.up.left.and.arrow.down.right")
          .font(.system(size: 15, weight: .medium))
      }
      .labelStyle(.iconOnly)
      .foregroundStyle(.mutedForeground)
      .frame(width: 36, height: 36)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .padding(.vertical, -8)
    .padding(.trailing, -8)
  }

  private func drawing(_ geometry: BaseMapGeometry, crop: CGRect, model: LessonMapModel)
    -> some View
  {
    LessonMapDrawing(model: model, geometry: geometry, crop: crop, selection: $selection)
      .aspectRatio(crop.width / max(crop.height, 1), contentMode: .fit)
      .frame(maxWidth: .infinity)
  }
}

enum LessonMapSelection: Hashable {
  case region(String)
  case mapClass(Int)

  var isClass: Bool {
    if case .mapClass = self { true } else { false }
  }
}

/// What the figure reads from a map visual: each class's color, which class a region is in, and
/// what a region's readout says.
struct LessonMapModel {
  struct Entry: Identifiable {
    let id: Int
    let label: String
    let color: Color
    let regions: [LessonMapVisual.Region]
  }

  let map: LessonMapVisual
  let entries: [Entry]
  private let classOf: [String: Int]

  /// The share of a crop's width its height must reach for a question to set the legend beside it.
  static let tallAspect = 0.85

  private static let ramp: [Color] = [.vizStep1, .vizStep2, .vizStep3, .vizStep4, .vizStep5]
  private static let series: [Color] = [
    .vizAccent, .vizSecondary, .vizHighlight, .vizSeries4, .vizSeries5, .vizSeries6,
  ]

  init(map: LessonMapVisual) {
    self.map = map
    let colors = Self.colors(scale: map.scale, count: map.classes.count)
    entries = map.classes.enumerated().map { index, mapClass in
      Entry(
        id: index, label: mapClass.label, color: colors[index],
        regions: mapClass.regions.sorted {
          $0.name.compare($1.name, locale: .appLanguage) == .orderedAscending
        })
    }
    classOf = Dictionary(
      map.classes.enumerated().flatMap { index, mapClass in
        mapClass.regions.map { ($0.id, index) }
      }, uniquingKeysWith: { first, _ in first })
  }

  /// Ranges step through the ramp evenly: two classes take steps 2 and 4, three 1, 3 and 5, four
  /// all but the middle. Categories take the series colors in order.
  static func steps(count: Int) -> [Int] {
    switch count {
    case ...1: [3]
    case 2: [2, 4]
    case 3: [1, 3, 5]
    case 4: [1, 2, 4, 5]
    default: [1, 2, 3, 4, 5]
    }
  }

  static func colors(scale: LessonMapVisual.Scale, count: Int) -> [Color] {
    switch scale {
    case .ranges:
      let steps = steps(count: count)
      return (0..<count).map { ramp[steps[min($0, steps.count - 1)] - 1] }
    case .categories:
      return (0..<count).map { series[$0 % series.count] }
    }
  }

  var listed: Set<String> { Set(classOf.keys) }

  func classIndex(of id: String) -> Int? { classOf[id] }

  func region(_ id: String) -> LessonMapVisual.Region? {
    classOf[id].flatMap { index in map.classes[index].regions.first { $0.id == id } }
  }

  /// A region's value with the map's unit, or its class's label on a map without values.
  func reading(_ region: LessonMapVisual.Region) -> String {
    if let value = region.value {
      return ActivityNumberFormat.format(value, unit: map.unit)
    }

    return classOf[region.id].map { map.classes[$0].label } ?? ""
  }

  /// The listed regions with room around them, as close as the drawing allows. A region the
  /// drawing doesn't have stays in the lists and off the map.
  func crop(in geometry: BaseMapGeometry) -> CGRect {
    let listed = listed
    return BaseMapFit.fit(
      map: geometry.size, maxZoom: geometry.maxZoom,
      boxes: geometry.regions.filter { listed.contains($0.id) }.map(\.box.rect))
  }

  func isTall(_ crop: CGRect) -> Bool {
    crop.height / max(crop.width, 1) >= Self.tallAspect
  }

  /// Choosing what's already chosen clears it.
  static func toggled(_ selection: LessonMapSelection?, to next: LessonMapSelection?)
    -> LessonMapSelection?
  {
    selection == next ? nil : next
  }
}

/// The colored regions. Borders are thin gaps in the card's color, the text color with more
/// contrast; regions the map doesn't list, and those of other classes while one is chosen, are
/// muted ground.
private struct LessonMapShapes: View {
  let model: LessonMapModel
  let geometry: BaseMapGeometry
  let transform: (CGSize) -> CGAffineTransform
  let selection: LessonMapSelection?
  var borderWidth = 1.0

  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    Canvas { context, size in
      let painter = BaseMapPainter(map: geometry, transform: transform(size))
      let border = contrast == .increased ? Color(.foreground) : Color.card

      painter.paint(in: context, border: border, borderWidth: borderWidth) { region in
        guard let index = model.classIndex(of: region.id) else { return Color.muted }

        if case .mapClass(let chosen) = selection, chosen != index {
          return Color.muted
        }

        return model.entries[index].color
      }

      if case .region(let id) = selection {
        painter.outline(id, in: context, color: Color(.foreground), width: 2)
      }
    }
    .accessibilityHidden(true)
  }
}

/// The inline map: it never pans, so the page scrolls over it, and a tap picks a region.
private struct LessonMapDrawing: View {
  let model: LessonMapModel
  let geometry: BaseMapGeometry
  let crop: CGRect
  @Binding var selection: LessonMapSelection?

  @State private var size = CGSize.zero

  var body: some View {
    LessonMapShapes(
      model: model, geometry: geometry,
      transform: { BaseMapFrame(crop: crop, width: $0.width).transform }, selection: selection
    )
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      size = $0
    }
    .contentShape(.rect)
    .onTapGesture { point in
      let transform = BaseMapFrame(crop: crop, width: size.width).transform
      let id = BaseMapHit.region(
        at: point, in: geometry, transform: transform, among: model.listed)
      selection = LessonMapModel.toggled(selection, to: id.map(LessonMapSelection.region))
    }
  }
}

/// The map at 58% of the width and the legend beside it, centered on each other.
private struct MapBesideLegend: Layout {
  private let share = 0.58
  private let spacing = 12.0

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 320
    let (mapSize, legendSize) = sizes(width: width, subviews: subviews)
    return CGSize(width: width, height: max(mapSize.height, legendSize.height))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    guard subviews.count == 2 else { return }
    let (mapSize, legendSize) = sizes(width: bounds.width, subviews: subviews)
    subviews[0].place(
      at: CGPoint(x: bounds.minX, y: bounds.midY), anchor: .leading,
      proposal: ProposedViewSize(mapSize))
    subviews[1].place(
      at: CGPoint(x: bounds.minX + mapSize.width + spacing, y: bounds.midY), anchor: .leading,
      proposal: ProposedViewSize(legendSize))
  }

  private func sizes(width: Double, subviews: Subviews) -> (CGSize, CGSize) {
    guard subviews.count == 2 else { return (.zero, .zero) }
    let mapWidth = (width * share).rounded()
    let legendWidth = max(width - mapWidth - spacing, 0)
    let map = subviews[0].sizeThatFits(ProposedViewSize(width: mapWidth, height: nil))
    let legend = subviews[1].sizeThatFits(ProposedViewSize(width: legendWidth, height: nil))
    return (
      CGSize(width: mapWidth, height: map.height), CGSize(width: legendWidth, height: legend.height)
    )
  }
}

/// Each class's swatch touching its label, lowest first: two columns under the map, one beside it
/// or at large text. Tapping one leaves that class alone in color; again clears it.
struct LessonMapLegend: View {
  let model: LessonMapModel
  @Binding var selection: LessonMapSelection?
  let isColumn: Bool
  var describesRegions = false

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    let columns = isColumn || dynamicTypeSize.isAccessibilitySize ? 1 : 2

    LazyVGrid(
      columns: Array(
        repeating: GridItem(.flexible(), spacing: 8, alignment: .leading), count: columns),
      alignment: .leading, spacing: 0
    ) {
      ForEach(model.entries) { entry in
        entryButton(entry)
      }
    }
    .padding(.horizontal, -6)
  }

  private func entryButton(_ entry: LessonMapModel.Entry) -> some View {
    let isChosen = selection == .mapClass(entry.id)
    let isDimmed = !isChosen && selection?.isClass == true

    return Button {
      selection = LessonMapModel.toggled(selection, to: .mapClass(entry.id))
    } label: {
      HStack(spacing: 8) {
        LessonMapSwatch(color: entry.color)
          .opacity(isDimmed ? 0.3 : 1)

        Text(entry.label)
          .typeStyle(.meta.weight(isChosen ? .medium : .regular))
          .foregroundStyle(isDimmed ? Color.mutedForeground : Color(.foreground))
          .multilineTextAlignment(.leading)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      .padding(.horizontal, 6)
      .padding(.vertical, 4)
      .frame(minHeight: 36)
      .background {
        if isChosen {
          RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
            .fill(Color.selectedTint)
            .strokeBorder(Color(.foreground).opacity(0.3))
        }
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityValue(
      describesRegions && isChosen
        ? entry.regions.map { region in
          region.value == nil ? region.name : "\(region.name), \(model.reading(region))"
        }.joined(separator: "; ") : ""
    )
    .accessibilityAddTraits(isChosen ? [.isHeader, .isSelected] : .isHeader)
  }
}

struct LessonMapSwatch: View {
  let color: Color

  @ScaledMetric(relativeTo: .caption) private var side = 14.0

  var body: some View {
    RoundedRectangle(cornerRadius: 3, style: .continuous)
      .fill(color)
      .strokeBorder(Color.primary.opacity(0.1))
      .frame(width: side, height: side)
      .accessibilityHidden(true)
  }
}

/// Under the legend: the tapped region's value, or the chosen class's regions.
struct LessonMapDetail: View {
  let model: LessonMapModel
  let selection: LessonMapSelection?

  var body: some View {
    switch selection {
    case .region(let id):
      if let region = model.region(id), let index = model.classIndex(of: id) {
        HStack(spacing: 8) {
          LessonMapSwatch(color: model.entries[index].color)
          Text(region.name).typeStyle(.body.weight(.semibold))
          Text(model.reading(region)).typeStyle(.body).monospacedDigit()
        }
        .accessibilityElement(children: .combine)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 12)
        .overlay(alignment: .top) { Divider() }
      }
    case .mapClass(let index):
      LessonMapRegionRows(model: model, entry: model.entries[index])
        .padding(.top, 8)
        .overlay(alignment: .top) { Divider() }
    case nil:
      EmptyView()
    }
  }
}

/// A class's regions in two columns, alphabetical, each with its value when the map has values.
struct LessonMapRegionRows: View {
  let model: LessonMapModel
  let entry: LessonMapModel.Entry

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    let columns = dynamicTypeSize.isAccessibilitySize ? 1 : 2

    LazyVGrid(
      columns: Array(
        repeating: GridItem(.flexible(), spacing: 16, alignment: .leading), count: columns),
      alignment: .leading, spacing: 0
    ) {
      ForEach(entry.regions, id: \.id) { region in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(region.name)
            .frame(maxWidth: .infinity, alignment: .leading)

          if region.value != nil {
            Text(model.reading(region)).monospacedDigit()
          }
        }
        .typeStyle(.body)
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// Every class open, for a map whose drawing didn't load.
private struct LessonMapClassList: View {
  let model: LessonMapModel

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(model.entries) { entry in
        VStack(alignment: .leading, spacing: 4) {
          HStack(spacing: 8) {
            LessonMapSwatch(color: entry.color)
            Text(entry.label).typeStyle(.body.weight(.medium))
          }
          .accessibilityElement(children: .combine)
          .accessibilityAddTraits(.isHeader)

          LessonMapRegionRows(model: model, entry: entry)
        }
      }
    }
  }
}

/// The map full screen: pinch, pan and the zoom buttons, with the legend and the readout pinned
/// under it and the same taps.
private struct LessonMapEnlarged: View {
  let model: LessonMapModel
  let geometry: BaseMapGeometry
  @Binding var selection: LessonMapSelection?

  @Environment(\.dismiss) private var dismiss
  @State private var zoom = 1.0
  @State private var offset = CGSize.zero
  @GestureState private var pinch = 1.0
  @GestureState private var drag = CGSize.zero

  private static let maxZoom = 8.0
  private static let step = 1.6

  var body: some View {
    let crop = model.crop(in: geometry)

    NavigationStack {
      VStack(spacing: 0) {
        GeometryReader { proxy in
          let size = proxy.size
          let shownZoom = min(max(zoom * pinch, 1), Self.maxZoom)
          let shownOffset = Self.bounded(
            CGSize(width: offset.width + drag.width, height: offset.height + drag.height),
            crop: crop, in: size, zoom: shownZoom)
          let transform = { (canvas: CGSize) in
            Self.transform(crop: crop, in: canvas, zoom: shownZoom, offset: shownOffset)
          }

          LessonMapShapes(
            model: model, geometry: geometry, transform: transform, selection: selection,
            borderWidth: 1.25
          )
          .contentShape(.rect)
          .gesture(
            MagnifyGesture()
              .updating($pinch) { value, state, _ in state = value.magnification }
              .onEnded { value in setZoom(zoom * value.magnification) }
              .simultaneously(
                with: DragGesture(minimumDistance: 4)
                  .updating($drag) { value, state, _ in state = value.translation }
                  .onEnded { value in
                    offset = Self.bounded(
                      CGSize(
                        width: offset.width + value.translation.width,
                        height: offset.height + value.translation.height),
                      crop: crop, in: size, zoom: zoom)
                  })
          )
          .onTapGesture { point in
            let id = BaseMapHit.region(
              at: point, in: geometry, transform: transform(size), among: model.listed)
            selection = LessonMapModel.toggled(selection, to: id.map(LessonMapSelection.region))
          }
          .overlay(alignment: .bottomTrailing) {
            zoomButtons.padding(16)
          }
        }
        .clipped()

        Divider()

        VStack(alignment: .leading, spacing: 12) {
          LessonMapLegend(model: model, selection: $selection, isColumn: false)
          LessonMapDetail(model: model, selection: selection)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
      }
      .background(Color.card)
      .taskTitle(Text(model.map.title))
      .taskClose {
        Button(role: .close) {
          dismiss()
        } label: {
          Label {
            Text("Close", tableName: "Player", comment: "Closes a lesson's map shown full screen")
          } icon: {
            Image(systemName: "xmark")
          }
        }
        .keyboardShortcut(.cancelAction)
      }
    }
  }

  private var zoomButtons: some View {
    VStack(spacing: 0) {
      zoomButton("plus", disabled: zoom >= Self.maxZoom) {
        setZoom(zoom * Self.step)
      } label: {
        Text("Zoom in", tableName: "Player", comment: "Zooms into a lesson's map")
      }
      Divider()
      zoomButton("minus", disabled: zoom <= 1) {
        setZoom(zoom / Self.step)
      } label: {
        Text("Zoom out", tableName: "Player", comment: "Zooms out of a lesson's map")
      }
      Divider()
      zoomButton("arrow.counterclockwise", disabled: zoom <= 1 && offset == .zero) {
        zoom = 1
        offset = .zero
      } label: {
        Text(
          "Fit to screen", tableName: "Player",
          comment: "Shows a lesson's whole map again after zooming")
      }
    }
    .frame(width: 44)
    .background(Color.card, in: .rect(cornerRadius: Radius.xl))
    .overlay { RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(Color.border) }
    .shadow(color: .black.opacity(0.08), radius: 4, y: 1)
  }

  private func zoomButton(
    _ symbol: String, disabled: Bool, action: @escaping () -> Void, label: () -> Text
  ) -> some View {
    Button(action: action) {
      Label {
        label()
      } icon: {
        Image(systemName: symbol)
      }
      .labelStyle(.iconOnly)
      .font(.system(size: 17, weight: .medium))
      .foregroundStyle(Color(.foreground))
      .frame(width: 44, height: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(disabled)
  }

  private func setZoom(_ value: Double) {
    let next = min(max(value, 1), Self.maxZoom)
    offset = CGSize(width: offset.width * next / zoom, height: offset.height * next / zoom)
    zoom = next

    if zoom == 1 {
      offset = .zero
    }
  }

  /// Keeps the map's middle on the screen, so it can't be dragged away.
  private static func bounded(_ offset: CGSize, crop: CGRect, in canvas: CGSize, zoom: Double)
    -> CGSize
  {
    let fit = min(canvas.width / max(crop.width, 1), canvas.height / max(crop.height, 1))
    let reach = CGSize(
      width: max(crop.width * fit * zoom - canvas.width, 0) / 2 + canvas.width / 4,
      height: max(crop.height * fit * zoom - canvas.height, 0) / 2 + canvas.height / 4)

    return CGSize(
      width: min(max(offset.width, -reach.width), reach.width),
      height: min(max(offset.height, -reach.height), reach.height))
  }

  /// The crop fitted whole in the canvas, then zoomed about the canvas's center and moved.
  private static func transform(crop: CGRect, in canvas: CGSize, zoom: Double, offset: CGSize)
    -> CGAffineTransform
  {
    let fit = min(canvas.width / max(crop.width, 1), canvas.height / max(crop.height, 1))
    let scale = fit * zoom
    let center = CGPoint(x: canvas.width / 2 + offset.width, y: canvas.height / 2 + offset.height)

    return CGAffineTransform(translationX: center.x, y: center.y)
      .scaledBy(x: scale, y: scale)
      .translatedBy(x: -crop.midX, y: -crop.midY)
  }
}
