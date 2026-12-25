import SwiftUI

struct RegionPractice: View {
  let context: ActivityCanvasContext
  let baseMapId: String
  let target: RegionFields.Target
  @Environment(BaseMapStore.self) private var maps: BaseMapStore?
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme
  @Environment(\.locale) private var locale
  /// Land against the page, clear enough in dark to tell one region from the next.
  private var land: Color { Color(.foreground).opacity(scheme == .dark ? 0.25 : 0.15) }
  private var picked: [String] { context.answer?.ids ?? [] }

  var body: some View {
    let labels = regionLabels(baseMapId, locale: locale)
    let resource = maps?.map(baseMapId)
    let colors = legendColors(target)
    VStack(alignment: .leading, spacing: 16) {
      if let geometry = resource?.value {
        let crop = CGRect(x: 0, y: 0, width: geometry.width, height: geometry.height)
        GeometryReader { proxy in
          let transform = BaseMapFrame(crop: crop, width: proxy.size.width).transform
          Canvas { graphics, _ in
            let painter = BaseMapPainter(map: geometry, transform: transform)
            let border = contrast == .increased ? Color(.foreground) : Color(.background)
            painter.paint(in: graphics, border: border, borderWidth: 0.6, insets: .border) {
              region in
              guard labels[region.id] != nil else { return .muted }
              if context.phase.isChecked {
                if let color = colors[region.id] { return color }
                if target.ids.contains(region.id) { return .success.opacity(0.4) }
                if picked.contains(region.id) { return .destructive.opacity(0.2) }
              }
              if region.id == context.wrongPart { return .destructive.opacity(0.2) }
              return picked.contains(region.id) ? .vizAccent : land
            }
            for region in geometry.regions {
              let wrong = region.id == context.wrongPart
              let selected = picked.contains(region.id) || wrong
              let correct = target.ids.contains(region.id)
              if selected || (context.phase.isChecked && correct) {
                let color: Color =
                  context.phase.isChecked
                  ? (correct ? .successText : .destructiveText)
                  : (wrong ? .destructiveText : .vizAccent)
                graphics.stroke(
                  painter.path(region.path), with: .color(color),
                  style: StrokeStyle(lineWidth: 2, lineJoin: .round, dash: selected ? [] : [4, 2]))
              }
            }
          }
          .accessibilityHidden(true).contentShape(.rect)
          .onTapGesture { point in
            if let id = BaseMapHit.region(
              at: point, in: geometry, transform: transform, among: Set(labels.keys))
            {
              change(target.tapping(id, picked: picked))
            }
          }.allowsHitTesting(!context.phase.isChecked)
        }
        .aspectRatio(crop.width / crop.height, contentMode: .fit)
        .frame(
          maxHeight: context.use == .turn
            ? nil : (context.showsDebrief && target.legend != nil ? 224 : 288)
        )
        .frame(maxWidth: .infinity)
        if context.use == .whole && !context.showsDebrief {
          pickers(labels).disabled(context.phase.isChecked)
        }
      } else if let resource {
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
      if context.showsDebrief {
        RegionResult(baseMapId: baseMapId, target: target, picked: picked)
      }
    }.loads(resource.map { [$0] } ?? [], refreshable: false)
  }

  private func change(_ ids: [String]) {
    context.setAnswer(ids.isEmpty ? nil : .selection(ids))
  }

  private func pickers(_ names: [String: String]) -> some View {
    let regions = RegionFields.regions(baseMapId)
    let choices = Dictionary(
      uniqueKeysWithValues: regions.map { region in
        let name = names[region.id] ?? region.name
        let label = context.phase.isChecked ? name : region.position.label
        let option =
          !context.phase.isChecked
          ? region.ordinal.map { "\(label) (\($0.formatted()))" } ?? label : label
        let spoken = context.phase.isChecked ? name : "\(option), \(name)"
        return (
          region.id, (label: target.count == 1 ? label : option, option: option, spoken: spoken)
        )
      })
    let answer = String(localized: "Your answer", table: "Player")
    return VStack(spacing: 8) {
      ForEach(0..<target.count, id: \.self) { index in
        let current = picked.indices.contains(index) ? picked[index] : ""
        let label =
          target.count == 1
          ? answer : "\(answer) \((index+1).formatted())/\(target.count.formatted())"
        Menu {
          Picker(
            selection: Binding(
              get: { current },
              set: { id in
                var next = picked
                if index < next.count { next[index] = id } else { next.append(id) }
                change(next.filter { !$0.isEmpty })
              })
          ) {
            Text(verbatim: label).tag("")
            ForEach(regions, id: \.id) { region in
              let id = region.id
              Text(verbatim: choices[id]?.option ?? label)
                .accessibilityLabel(Text(verbatim: choices[id]?.spoken ?? label))
                .tag(id).disabled(
                  id != current && picked.contains(id))
            }
          } label: {
            Text(verbatim: label)
          }
        } label: {
          HStack {
            Text(verbatim: choices[current]?.label ?? label)
            Spacer()
            Image(systemName: "chevron.down").foregroundStyle(.mutedForeground)
          }.padding(.horizontal, 12).fieldBorder()
        }.buttonStyle(.plain).disabled(index > picked.count)
          .accessibilityLabel(Text(verbatim: label)).accessibilityValue(
            Text(verbatim: choices[current]?.spoken ?? ""))
      }
    }.typeStyle(.body)
  }

}

extension RegionFields.Region.Position {
  fileprivate var label: String {
    switch self {
    case .topLeft:
      String(
        localized: "Top left", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .topCenter:
      String(
        localized: "Top center", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .topRight:
      String(
        localized: "Top right", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .middleLeft:
      String(
        localized: "Middle left", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .center:
      String(
        localized: "Center", table: "Activities", comment: "Where a region is on an unlabeled map.")
    case .middleRight:
      String(
        localized: "Middle right", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .bottomLeft:
      String(
        localized: "Bottom left", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .bottomCenter:
      String(
        localized: "Bottom center", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    case .bottomRight:
      String(
        localized: "Bottom right", table: "Activities",
        comment: "Where a region is on an unlabeled map.")
    }
  }
}

private func regionLabels(_ baseMapId: String, locale: Locale) -> [String: String] {
  func name(_ id: String, fallback: String) -> String {
    if id.count == 2 { return locale.localizedString(forRegionCode: id) ?? fallback }
    if baseMapId == "world-continents" {
      let key =
        ["northAmerica": "North America", "southAmerica": "South America"][id] ?? id.capitalized
      return Bundle.main.localizedString(forKey: key, value: key, table: "Activities")
    }
    // By the English name, as an id can name a state on one map and a region on another (BR-SE).
    if locale.language.languageCode == "pt" {
      return [
        "Federal District": "Distrito Federal", "Central-West": "Centro-Oeste", "North": "Norte",
        "Northeast": "Nordeste", "South": "Sul", "Southeast": "Sudeste",
      ][fallback] ?? fallback
    }
    return fallback
  }

  return Dictionary(
    uniqueKeysWithValues: RegionFields.names(baseMapId).map {
      ($0.key, name($0.key, fallback: $0.value))
    })
}

private func legendColors(_ target: RegionFields.Target) -> [String: Color] {
  guard let legend = target.legend else { return [:] }
  let values = Set(legend.compactMap(\.value)).sorted()
  var categories: [String] = []
  for item in legend {
    if let category = item.category, !categories.contains(category) {
      categories.append(category)
    }
  }
  let count = values.isEmpty ? categories.count : min(5, values.count)
  let colors = LessonMapModel.colors(scale: values.isEmpty ? .categories : .ranges, count: count)
  var result: [String: Color] = [:]
  for entry in legend {
    if let value = entry.value, let i = values.firstIndex(of: value) {
      result[entry.id] = colors[i * count / values.count]
    }
    if let category = entry.category, let i = categories.firstIndex(of: category) {
      result[entry.id] = colors[i]
    }
  }
  return result
}

struct RegionResult: View {
  let baseMapId: String
  let target: RegionFields.Target
  let picked: [String]
  @Environment(\.locale) private var locale

  var body: some View {
    let names = regionLabels(baseMapId, locale: locale)
    let colors = legendColors(target)
    func list(_ ids: [String]) -> Text {
      Text(verbatim: ids.map { names[$0] ?? $0 }.formatted(.list(type: .and).locale(locale))).bold()
    }
    return VStack(alignment: .leading, spacing: 8) {
      if !picked.isEmpty {
        let answer = Text("Your answer", tableName: "Player").foregroundStyle(.mutedForeground)
        Text("\(answer) \(list(picked))")
      }
      if Set(picked) != Set(target.ids) {
        let correct = Text("Correct answer", tableName: "Player").foregroundStyle(.successText)
        Text("\(correct) \(list(target.ids))")
      }
      ForEach(target.legend ?? [], id: \.id) { entry in
        HStack(spacing: 8) {
          if let color = colors[entry.id] { LessonMapSwatch(color: color) }
          Text(verbatim: names[entry.id] ?? entry.id)
          Spacer()
          if let value = entry.value {
            Text(
              verbatim: ActivityNumberFormat.format(
                value, unit: target.unit, digits: writtenFractionDigits(value)))
          } else if let category = entry.category {
            Text(verbatim: category)
          }
        }.accessibilityElement(children: .combine)
      }
    }.typeStyle(.body.monospacedDigit())
  }
}
