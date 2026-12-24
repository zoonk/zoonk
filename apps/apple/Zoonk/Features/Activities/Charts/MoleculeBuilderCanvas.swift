import SwiftUI

/// Any complete structure with the formula's atoms is right.
struct MoleculeBuilderCanvas: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let context: ActivityCanvasContext
  let fields: MoleculeBuilderFields

  private struct Snapshot: Codable, Hashable, Sendable {
    var build: MoleculeBuild
    var layout: [String: MoleculeModel.Point]
    var selectedId: String?

    private enum CodingKeys: CodingKey { case build, layout, selectedId }
    private enum Parts: CodingKey { case atoms, bonds }

    init(build: MoleculeBuild, layout: [String: MoleculeModel.Point], selectedId: String?) {
      self.build = build
      self.layout = layout
      self.selectedId = selectedId
    }

    init(from decoder: any Decoder) throws {
      let values = try decoder.container(keyedBy: CodingKeys.self)
      let parts = try values.nestedContainer(keyedBy: Parts.self, forKey: .build)
      build = .empty
      build.atoms = try parts.decode([MoleculeBuild.Atom].self, forKey: .atoms)
      build.bonds = try parts.decode([MoleculeBuild.Bond].self, forKey: .bonds)
      layout = try values.decode([String: MoleculeModel.Point].self, forKey: .layout)
      selectedId = try values.decodeIfPresent(String.self, forKey: .selectedId)
    }

    func encode(to encoder: any Encoder) throws {
      var values = encoder.container(keyedBy: CodingKeys.self)
      var parts = values.nestedContainer(keyedBy: Parts.self, forKey: .build)
      try parts.encode(build.atoms, forKey: .atoms)
      try parts.encode(build.bonds, forKey: .bonds)
      try values.encode(layout, forKey: .layout)
      try values.encode(selectedId, forKey: .selectedId)
    }
  }

  @ActivityState private var state: Snapshot
  @ActivityState("history") private var history: [Snapshot] = []

  init(context: ActivityCanvasContext, fields: MoleculeBuilderFields) {
    self.context = context
    self.fields = fields

    let answered = context.answer.flatMap { try? $0.decode(as: MoleculeBuild.self) }
    let build =
      context.answer?.kind == "revealed"
      ? MoleculeModel.parse(fields.formula).flatMap(MoleculeModel.findStructure) ?? .empty
      : answered.flatMap { $0.kind == "molecule" ? $0 : nil } ?? .empty
    _state = ActivityState(
      wrappedValue: Snapshot(build: build, layout: MoleculeModel.layout(build), selectedId: nil),
      "state")
  }

  private var target: [(element: String, count: Int)] { MoleculeModel.parse(fields.formula) ?? [] }

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  var body: some View {
    ChartsCanvas {
      if context.phase == .explore {
        MoleculeExample(fields: fields)
      } else {
        question
      }
    }
  }

  @ViewBuilder
  private var question: some View {
    let build = state.build
    let selectedName: String? = build.atoms.first { !isChecked && $0.id == state.selectedId }
      .map { MoleculeWords.name($0) }

    drawing(build)

    if context.use != .turn {
      status(build)
      toolsRow(build, selectedName: selectedName)

      palette(selectedName: selectedName)
        .opacity(isChecked ? 0.6 : 1)
        .allowsHitTesting(!isChecked)
        .accessibilityHidden(isChecked)
    }
  }

  private func drawing(_ build: MoleculeBuild) -> some View {
    let onPress: ((String) -> Void)? = isChecked ? nil : { press($0) }
    let selected = build.atoms.first { $0.id == state.selectedId }

    return MoleculeDrawing(
      build: build, layout: state.layout, selectedId: isChecked ? nil : state.selectedId,
      atomLabel: { MoleculeWords.atomLabel($0, in: $1) }, onPress: onPress,
      bondHint: selected.map { Self.bondHint(MoleculeWords.name($0)) }
    )
    .background { MoleculeGround() }
    .accessibilityElement(children: .contain)
    .accessibilityIdentifier("molecule-drawing")
    .animation(reduceMotion ? nil : .snappy, value: state.layout)
  }

  /// What pressing another atom does while one is selected, for VoiceOver: sighted learners see
  /// the ring and the open-bond dots.
  private static func bondHint(_ atom: String) -> String {
    String(
      localized:
        "\(atom) is selected. Pick another atom to bond them, or an element to add one bonded to it.",
      table: "ActivitiesCharts")
  }

  private func status(_ build: MoleculeBuild) -> some View {
    let over = build.atoms.first {
      MoleculeModel.bondsUsed(build, $0.id) > MoleculeModel.valence(of: $0.element)
    }
    let open = build.atoms.filter {
      MoleculeModel.bondsUsed(build, $0.id) < MoleculeModel.valence(of: $0.element)
    }.count

    func openBonds(_ count: Int) -> Text {
      Text(
        "\(count) atoms have open bonds, shown as dots.", tableName: "ActivitiesCharts",
        comment: "Atoms that still need bonds"
      )
    }

    return ZStack(alignment: .leading) {
      openBonds(1).hidden()
      openBonds(2).hidden()

      if let over {
        Text(
          "\(MoleculeWords.name(over)) has more bonds than it can make.",
          tableName: "ActivitiesCharts"
        )
        .foregroundStyle(.destructiveText)
        .typeWeight(.medium)
      } else if open > 0 {
        openBonds(open).foregroundStyle(.mutedForeground)
      } else if !build.atoms.isEmpty {
        Text(
          "Every atom has all its bonds.", tableName: "ActivitiesCharts"
        )
        .foregroundStyle(.successText)
        .typeWeight(.medium)
      }
    }
    .typeStyle(.body)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func toolsRow(_ build: MoleculeBuild, selectedName: String?) -> some View {
    let order = target.map(\.element)
    let built = MoleculeModel.formulaText(MoleculeModel.builtCounts(build, order: order))

    return HStack(spacing: 8) {
      if !build.atoms.isEmpty {
        Text(verbatim: built)
          .typeStyle(.body.monospacedDigit())
          .foregroundStyle(.mutedForeground)
          .accessibilityLabel(Text("Built: \(built)", tableName: "ActivitiesCharts"))
      }

      Spacer(minLength: 0)

      tools(selectedName: selectedName)
        .opacity(isChecked ? 0.6 : 1)
        .allowsHitTesting(!isChecked)
        .accessibilityHidden(isChecked)
    }
  }

  private func tools(selectedName: String?) -> some View {
    HStack(spacing: 8) {
      Button(action: undo) {
        Label {
          Text("Undo", tableName: "ActivitiesCharts")
        } icon: {
          Image(systemName: "arrow.uturn.backward")
        }
      }
      .disabled(history.isEmpty)

      Button(action: remove) {
        Label {
          Text(
            "Remove", tableName: "ActivitiesCharts",
            comment:
              "[activity-remove] Button that removes the atom the learner selected from the molecule."
          )
        } icon: {
          Image(systemName: "trash")
        }
      }
      .disabled(selectedName == nil)
      .accessibilityLabel(
        selectedName.map {
          Text(
            "Remove \($0)", tableName: "ActivitiesCharts")
        }
          ?? Text(
            "Remove the selected atom", tableName: "ActivitiesCharts",
            comment: "Removes the selected atom"))
    }
    .labelStyle(.iconOnly)
    .buttonStyle(.outline.icon)
    .controlSize(.large)
  }

  private func palette(selectedName: String?) -> some View {
    FlowLayout(spacing: 8) {
      ForEach(fields.elements, id: \.self) { element in
        Button {
          add(element)
        } label: {
          HStack(spacing: 8) {
            MoleculeSwatch(element: element)
            Text(
              "\(MoleculeModel.valence(of: element)) bonds", tableName: "ActivitiesCharts",
              comment: "How many bonds an element makes"
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .lineLimit(1)
          }
        }
        .buttonStyle(MoleculeElementStyle())
        .disabled(state.build.atoms.count >= MoleculeWords.maxAtoms)
        .accessibilityLabel(
          selectedName.map {
            Text(
              "Add \(MoleculeWords.elementName(element)) bonded to \($0)",
              tableName: "ActivitiesCharts")
          }
            ?? Text(
              "Add \(MoleculeWords.elementName(element))", tableName: "ActivitiesCharts"))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func commit(_ next: Snapshot, announce: String) {
    history.append(state)
    state = next
    changed(announce)
  }

  private func changed(_ text: String) {
    announcePolitely(text)

    switch context.check {
    case .numeric:
      context.setAnswer(
        state.build.bonds.isEmpty ? nil : .numeric(Double(state.build.bondTotal)))
    case .interaction:
      context.setAnswer(
        state.build.atoms.isEmpty ? nil : try? ActivityAnswer(encoding: state.build))
    default:
      break
    }
  }

  private func add(_ element: String) {
    let (build, id) = MoleculeModel.add(element, to: state.build, bondTo: state.selectedId)
    var layout = state.layout
    layout[id] = MoleculeModel.place(anchor: state.selectedId, layout: state.layout)
    let atom = build.atoms.first { $0.id == id }
    let anchor = state.build.atoms.first { $0.id == state.selectedId }
    let text =
      anchor.map { anchor in
        String(
          localized:
            "Added \(atom.map(MoleculeWords.name) ?? ""), bonded to \(MoleculeWords.name(anchor)).",
          table: "ActivitiesCharts")
      }
      ?? String(
        localized: "Added \(atom.map(MoleculeWords.name) ?? "").", table: "ActivitiesCharts")

    commit(
      Snapshot(
        build: build, layout: MoleculeModel.relax(layout, bonds: build.bonds),
        selectedId: state.selectedId ?? id),
      announce: text)
  }

  private func press(_ id: String) {
    guard let selectedId = state.selectedId, selectedId != id else {
      let next = state.selectedId == id ? nil : id
      state.selectedId = next
      let atom = state.build.atoms.first { $0.id == next }
      let text =
        atom.map {
          String(
            localized: "\(MoleculeWords.name($0)) selected.", table: "ActivitiesCharts")
        }
        ?? String(
          localized: "Nothing selected.", table: "ActivitiesCharts")
      announcePolitely(text)
      return
    }

    let build = MoleculeModel.stepBond(state.build, selectedId, id)
    let order = MoleculeModel.bondOrder(build, selectedId, id)
    let first = build.atoms.first { $0.id == selectedId }.map(MoleculeWords.name) ?? ""
    let second = build.atoms.first { $0.id == id }.map(MoleculeWords.name) ?? ""

    commit(
      Snapshot(
        build: build, layout: MoleculeModel.relax(state.layout, bonds: build.bonds),
        selectedId: selectedId),
      announce: MoleculeWords.bondText(first, second, order))
  }

  private func remove() {
    guard let selectedId = state.selectedId else {
      return
    }

    let atom = state.build.atoms.first { $0.id == selectedId }
    let build = MoleculeModel.remove(selectedId, from: state.build)
    var layout = state.layout
    layout[selectedId] = nil

    commit(
      Snapshot(
        build: build, layout: MoleculeModel.relax(layout, bonds: build.bonds), selectedId: nil),
      announce: String(
        localized: "Removed \(atom.map(MoleculeWords.name) ?? "").", table: "ActivitiesCharts"))
  }

  private func undo() {
    guard let previous = history.popLast() else {
      return
    }

    state = previous
    changed(
      String(localized: "Undone.", table: "ActivitiesCharts"))
  }

}

private struct MoleculeDrawing: View {
  let build: MoleculeBuild
  let layout: [String: MoleculeModel.Point]
  let selectedId: String?
  let atomLabel: (MoleculeBuild.Atom, MoleculeBuild) -> String
  let onPress: ((String) -> Void)?
  var bondHint: String?
  var fitsStructure = false
  var showsBondStatus = true

  private static let radius = 23.0
  private static let bondGap = 5.0
  private static let openDotRadius = 4.5
  private static let openDotDistance = radius + 9
  private static let openDotSpread = 28.0
  private static let ringGap = 4.0

  private var viewBox: CGRect {
    guard fitsStructure, !layout.isEmpty else {
      return CGRect(x: 0, y: 0, width: MoleculeModel.size.width, height: MoleculeModel.size.height)
    }

    let padding = Self.radius + 14
    return layout.values.reduce(CGRect.null) { bounds, point in
      bounds.union(
        CGRect(x: point.x - padding, y: point.y - padding, width: 2 * padding, height: 2 * padding))
    }
  }

  var body: some View {
    let box = viewBox
    GeometryReader { geometry in
      let scale = min(geometry.size.width / box.width, geometry.size.height / box.height)
      let offset = CGPoint(
        x: geometry.size.width / 2 - box.midX * scale,
        y: geometry.size.height / 2 - box.midY * scale)
      let at = { (id: String) -> CGPoint? in
        layout[id].map { CGPoint(x: offset.x + $0.x * scale, y: offset.y + $0.y * scale) }
      }

      ZStack {
        Canvas { canvas, _ in
          for bond in build.bonds {
            guard let from = at(bond.from), let to = at(bond.to) else { continue }
            let length = max(hypot(to.x - from.x, to.y - from.y), 1)
            let normal = CGPoint(x: -(to.y - from.y) / length, y: (to.x - from.x) / length)

            for line in 0..<bond.order {
              let shift = (Double(line) - Double(bond.order - 1) / 2) * Self.bondGap * 2 * scale
              var path = Path()
              path.move(to: CGPoint(x: from.x + normal.x * shift, y: from.y + normal.y * shift))
              path.addLine(to: CGPoint(x: to.x + normal.x * shift, y: to.y + normal.y * shift))
              canvas.stroke(
                path, with: .color(Color(.foreground).opacity(0.75)),
                style: StrokeStyle(lineWidth: 3 * scale, lineCap: .round))
            }
          }
        }

        ForEach(build.atoms, id: \.id) { atom in
          if let point = at(atom.id) {
            atomView(atom, scale: scale)
              .position(point)
          }
        }
      }
    }
    .chartsPlotText()
    .aspectRatio(box.width / box.height, contentMode: .fit)
    .frame(maxWidth: fitsStructure ? 260 : 400)
    .frame(maxWidth: .infinity)
  }

  private enum Fill {
    case open, full, over
  }

  private func fill(_ atom: MoleculeBuild.Atom) -> Fill {
    guard showsBondStatus else { return .open }
    let used = MoleculeModel.bondsUsed(build, atom.id)
    let valence = MoleculeModel.valence(of: atom.element)
    return used > valence ? .over : used == valence ? .full : .open
  }

  @ViewBuilder
  private func atomView(_ atom: MoleculeBuild.Atom, scale: CGFloat) -> some View {
    let open = max(
      MoleculeModel.valence(of: atom.element) - MoleculeModel.bondsUsed(build, atom.id), 0)
    let radius = Self.radius * scale
    let style = MoleculeElementColors.of(atom.element)
    let state = fill(atom)
    let ring: (color: Color, width: CGFloat) =
      switch state {
      case .open: (Color(.foreground).opacity(0.25), 1.5)
      case .full: (.success, 3)
      case .over: (.destructive, 3)
      }
    let selectedRadius = (Self.radius + Self.ringGap) * scale

    let face = ZStack {
      if atom.id == selectedId {
        Circle()
          .fill(Color.vizAccent.opacity(0.2))
          .overlay { Circle().stroke(Color.vizAccent, lineWidth: 3 * scale) }
          .frame(width: selectedRadius * 2, height: selectedRadius * 2)
      }

      Circle()
        .fill(style.fill)
        .overlay { Circle().stroke(ring.color, lineWidth: ring.width * scale) }
        .frame(width: radius * 2, height: radius * 2)

      Text(verbatim: atom.element)
        .font(.system(size: 17 * scale, weight: .semibold))
        .foregroundStyle(style.text)

      ForEach(0..<open, id: \.self) { index in
        let angle = (-90 + Double(index) * Self.openDotSpread) * .pi / 180
        Circle()
          .fill(Color.warning)
          .overlay { Circle().stroke(Color(.background), lineWidth: 1.5 * scale) }
          .frame(width: Self.openDotRadius * 2 * scale, height: Self.openDotRadius * 2 * scale)
          .offset(
            x: cos(angle) * Self.openDotDistance * scale,
            y: sin(angle) * Self.openDotDistance * scale)
      }
    }
    .frame(width: max(radius * 2, 44), height: max(radius * 2, 44))
    .contentShape(.circle)

    if let onPress {
      Button {
        onPress(atom.id)
      } label: {
        face
      }
      .buttonStyle(DrawnPartStyle())
      .accessibilityLabel(Text(verbatim: atomLabel(atom, build)))
      .accessibilityHint(Text(verbatim: atom.id == selectedId ? "" : bondHint ?? ""))
      .accessibilityAddTraits(atom.id == selectedId ? .isSelected : [])
    } else {
      face
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: atomLabel(atom, build)))
    }
  }
}

private struct MoleculeGround: View {
  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    Canvas { context, size in
      let spacing: CGFloat = 18
      let radius: CGFloat = 1
      var dots = Path()

      for x in stride(from: spacing / 2, through: size.width, by: spacing) {
        for y in stride(from: spacing / 2, through: size.height, by: spacing) {
          dots.addEllipse(
            in: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2))
        }
      }

      context.fill(dots, with: .color(.vizGrid))
    }
    .background(Color(.background).opacity(0.6))
    .clipShape(shape)
    .accessibilityHidden(true)
  }
}

private struct MoleculeSwatch: View {
  let element: String

  var body: some View {
    let style = MoleculeElementColors.of(element)

    Circle()
      .fill(style.fill)
      .overlay { Circle().strokeBorder(Color(.foreground).opacity(0.25), lineWidth: 1) }
      .overlay {
        Text(verbatim: element)
          .font(.system(size: 12, weight: .semibold))
          .foregroundStyle(style.text)
      }
      .frame(width: 28, height: 28)
      .accessibilityHidden(true)
  }
}

private struct MoleculeElementStyle: ButtonStyle {
  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .padding(.horizontal, 8)
      .frame(minHeight: 44)
      .answerSurface(.idle, isPressed: configuration.isPressed)
      .opacity(isEnabled ? 1 : 0.5)
  }
}

/// Main's `element-style.ts`: atoms in the colors chemistry draws them (CPK), the same in every
/// theme.
private enum MoleculeElementColors {
  private static let ink = Color(red: 0.09, green: 0.09, blue: 0.09)

  static func of(_ element: String) -> (fill: Color, text: Color) {
    switch element {
    case "B": (Color(red: 0.99, green: 0.64, blue: 0.69), ink)
    case "Br": (Color(red: 0.73, green: 0.11, blue: 0.11), .white)
    case "C": (Color(red: 0.15, green: 0.15, blue: 0.15), .white)
    case "Cl": (Color(red: 0.29, green: 0.87, blue: 0.50), ink)
    case "F": (Color(red: 0.75, green: 0.95, blue: 0.39), ink)
    case "H": (.white, ink)
    case "I": (Color(red: 0.65, green: 0.55, blue: 0.98), ink)
    case "N": (Color(red: 0.38, green: 0.65, blue: 0.98), ink)
    case "O": (Color(red: 0.97, green: 0.44, blue: 0.44), ink)
    case "P": (Color(red: 0.98, green: 0.57, blue: 0.24), ink)
    case "S": (Color(red: 0.98, green: 0.80, blue: 0.08), ink)
    case "Si": (Color(red: 0.66, green: 0.64, blue: 0.62), ink)
    default: (Color(red: 0.64, green: 0.64, blue: 0.64), ink)
    }
  }
}

/// The names VoiceOver and the labels give atoms and bonds.
enum MoleculeWords {
  static func elementName(_ element: String) -> String {
    switch element {
    case "B": String(localized: "Boron", table: "ActivitiesCharts")
    case "Br":
      String(localized: "Bromine", table: "ActivitiesCharts")
    case "C": String(localized: "Carbon", table: "ActivitiesCharts")
    case "Cl":
      String(localized: "Chlorine", table: "ActivitiesCharts")
    case "F":
      String(localized: "Fluorine", table: "ActivitiesCharts")
    case "H":
      String(localized: "Hydrogen", table: "ActivitiesCharts")
    case "I": String(localized: "Iodine", table: "ActivitiesCharts")
    case "N":
      String(localized: "Nitrogen", table: "ActivitiesCharts")
    case "O": String(localized: "Oxygen", table: "ActivitiesCharts")
    case "P":
      String(localized: "Phosphorus", table: "ActivitiesCharts")
    case "S": String(localized: "Sulfur", table: "ActivitiesCharts")
    case "Si":
      String(localized: "Silicon", table: "ActivitiesCharts")
    default: element
    }
  }

  /// Main's `MAX_ATOMS`.
  static let maxAtoms = 16

  static func name(_ atom: MoleculeBuild.Atom) -> String {
    name(element: atom.element, number: String(atom.id.drop { !$0.isNumber }))
  }

  static func name(element: String, number: String) -> String {
    String(
      localized: "\(elementName(element)) \(number)", table: "ActivitiesCharts",
      comment: "[joined-parts] An atom's name, like Oxygen 2")
  }

  static func atomLabel(_ atom: MoleculeBuild.Atom, in build: MoleculeBuild) -> String {
    let used = MoleculeModel.bondsUsed(build, atom.id)
    return String(
      localized: "\(name(atom)): \(used) of \(MoleculeModel.valence(of: atom.element)) bonds",
      table: "ActivitiesCharts",
      locale: .appLanguage,
      comment: "An atom with its bonds used out of the bonds it makes, like Carbon 1: 2 of 4 bonds")
  }

  static func bondText(_ first: String, _ second: String, _ order: Int) -> String {
    String(
      localized: "\(first) and \(second): \(bondName(order)).", table: "ActivitiesCharts",
      comment: "Two atoms and the bond between them, like Carbon 1 and Oxygen 1: double bond.")
  }

  static func bondName(_ order: Int) -> String {
    switch order {
    case 0: String(localized: "no bond", table: "ActivitiesCharts", comment: "Two atoms not bonded")
    case 1: String(localized: "single bond", table: "ActivitiesCharts", comment: "A single bond")
    case 2: String(localized: "double bond", table: "ActivitiesCharts", comment: "A double bond")
    default: String(localized: "triple bond", table: "ActivitiesCharts", comment: "A triple bond")
    }
  }

  static func bondCaption(_ build: MoleculeBuild) -> String {
    var sentences = [
      String(
        localized: "\(build.bondTotal) bonds in all.", table: "ActivitiesCharts",
        comment: "How many bonds a complete molecule has")
    ]
    if build.bonds.contains(where: { $0.order == 2 }) {
      sentences.append(
        String(
          localized: "A double bond counts as two.", table: "ActivitiesCharts",
          comment: "How to count the double bonds in the drawing"))
    }
    if build.bonds.contains(where: { $0.order == 3 }) {
      sentences.append(
        String(
          localized: "A triple bond counts as three.", table: "ActivitiesCharts",
          comment: "How to count the triple bonds in the drawing"))
    }
    return sentences.joinedSentences()
  }

  static func describe(_ build: MoleculeBuild) -> String {
    let named = { (id: String) in build.atoms.first { $0.id == id }.map(name) ?? id }
    let bonds = build.bonds.map { bondText(named($0.from), named($0.to), $0.order) }
    let loose = build.atoms.filter { atom in
      !build.bonds.contains { $0.from == atom.id || $0.to == atom.id }
    }
    .map {
      String(
        localized: "\(name($0)) has no bonds.", table: "ActivitiesCharts")
    }

    return (bonds + loose).joinedSentences()
  }
}

/// One complete structure with the formula's atoms: the explanation screen's drawing, and "One
/// correct build" in Explain after a check.
struct MoleculeExample: View {
  let fields: MoleculeBuilderFields
  var title: Text?

  private var target: [(element: String, count: Int)] { MoleculeModel.parse(fields.formula) ?? [] }

  var body: some View {
    if let structure = MoleculeModel.findStructure(target) {
      VStack(alignment: .leading, spacing: 8) {
        Group {
          if let title {
            title.typeStyle(.body.weight(.medium))
          } else {
            Text(verbatim: MoleculeModel.formulaText(target)).typeStyle(.body)
          }
        }
        .foregroundStyle(.mutedForeground)

        MoleculeDrawing(
          build: structure, layout: MoleculeModel.layout(structure), selectedId: nil,
          atomLabel: { MoleculeWords.atomLabel($0, in: $1) }, onPress: nil, fitsStructure: true,
          showsBondStatus: title != nil)

        Text(verbatim: MoleculeWords.bondCaption(structure))
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
      .accessibilityValue(Text(verbatim: MoleculeWords.describe(structure)))
    }
  }
}
