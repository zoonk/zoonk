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
    let selectedName: String? = build.atoms.first { $0.id == state.selectedId }.map {
      MoleculeWords.name($0)
    }

    header(build)

    // The elements to tap come first, so the first screen shows what to do before an empty board.
    // Checked, the molecule stays as built and the palette and tools stay, dimmed; one correct
    // build is in Explain.
    palette(selectedName: selectedName)
      .opacity(isChecked ? 0.6 : 1)
      .disabled(isChecked)
      .accessibilityHidden(isChecked)

    drawing(build)
    status(build)

    tools(selectedName: selectedName)
      .opacity(isChecked ? 0.6 : 1)
      .disabled(isChecked)
      .accessibilityHidden(isChecked)
  }

  private func header(_ build: MoleculeBuild) -> some View {
    let order = target.map(\.element)
    let built = MoleculeModel.formulaText(MoleculeModel.builtCounts(build, order: order))

    return HStack {
      Text(
        "Target: \(MoleculeModel.formulaText(target))", tableName: "ActivitiesCharts",
        comment: "The molecule to build, like Target: CO₂"
      )
      .typeStyle(.body.weight(.medium))
      Spacer()
      if !build.atoms.isEmpty {
        Text(
          "Built: \(built)", tableName: "ActivitiesCharts"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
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

    return Group {
      if build.atoms.isEmpty {
        Text(verbatim: " ")
          .accessibilityHidden(true)
      } else if let over {
        Text(
          "\(MoleculeWords.name(over)) has more bonds than it can make.",
          tableName: "ActivitiesCharts"
        )
        .foregroundStyle(.destructiveText)
        .typeWeight(.medium)
      } else if open > 0 {
        Text(
          "\(open) atoms have open bonds, shown as dots.", tableName: "ActivitiesCharts",
          comment: "Atoms that still need bonds"
        )
        .foregroundStyle(.mutedForeground)
      } else {
        Text(
          "Every atom has all its bonds.", tableName: "ActivitiesCharts"
        )
        .foregroundStyle(.successText)
        .typeWeight(.medium)
      }
    }
    .typeStyle(.body)
  }

  private func tools(selectedName: String?) -> some View {
    HStack {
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
    .buttonStyle(.outline)
  }

  private func palette(selectedName: String?) -> some View {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 8)], spacing: 8) {
      ForEach(fields.elements, id: \.self) { element in
        Button {
          add(element)
        } label: {
          VStack(spacing: 2) {
            Text(verbatim: element).typeStyle(.body.weight(.semibold))
            Text(
              "\(MoleculeModel.valence(of: element)) bonds", tableName: "ActivitiesCharts",
              comment: "How many bonds an element makes"
            )
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
          }
          .padding(.vertical, 6)
        }
        .buttonStyle(ChartsChoiceStyle())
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

  private static let radius = 23.0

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
              let shift = (Double(line) - Double(bond.order - 1) / 2) * 6
              var path = Path()
              path.move(to: CGPoint(x: from.x + normal.x * shift, y: from.y + normal.y * shift))
              path.addLine(to: CGPoint(x: to.x + normal.x * shift, y: to.y + normal.y * shift))
              canvas.stroke(path, with: .style(.primary), lineWidth: 2.5)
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
    .frame(maxWidth: fitsStructure ? 260 : 480)
    .frame(maxWidth: .infinity)
  }

  @ViewBuilder
  private func atomView(_ atom: MoleculeBuild.Atom, scale: CGFloat) -> some View {
    let open = MoleculeModel.valence(of: atom.element) - MoleculeModel.bondsUsed(build, atom.id)
    let size = Self.radius * 2 * scale
    let style = Self.style(atom.element)

    let circle = ZStack {
      Circle().fill(style.fill)
      Circle().strokeBorder(
        atom.id == selectedId ? Color.primary : Color.border,
        lineWidth: atom.id == selectedId ? 3 : 1)
      Text(verbatim: atom.element)
        .typeStyle(.body.weight(.semibold))
        .foregroundStyle(style.text)
      ForEach(0..<max(open, 0), id: \.self) { index in
        let angle = Double(index) * 2 * .pi / Double(max(open, 1))
        Circle()
          .fill(.primary)
          .frame(width: 6, height: 6)
          .offset(x: sin(angle) * (size / 2 + 6), y: -cos(angle) * (size / 2 + 6))
      }
    }
    .frame(width: size, height: size)
    .frame(width: max(size, 44), height: max(size, 44))
    .contentShape(.circle)

    if let onPress {
      Button {
        onPress(atom.id)
      } label: {
        circle
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(verbatim: atomLabel(atom, build)))
      .accessibilityHint(Text(verbatim: atom.id == selectedId ? "" : bondHint ?? ""))
      .accessibilityAddTraits(atom.id == selectedId ? .isSelected : [])
    } else {
      circle
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: atomLabel(atom, build)))
    }
  }

  /// Atoms in the colors chemistry draws them (CPK), adapted to the system palette.
  private static func style(_ element: String) -> (fill: Color, text: Color) {
    switch element {
    case "C": (Color(.darkGray), .white)
    case "H": (Color(.systemBackground), .primary)
    case "O": (.red, .white)
    case "N": (.blue, .white)
    case "S": (.yellow, .black)
    case "P": (.orange, .black)
    case "Cl", "F": (.green, .black)
    case "Br": (.brown, .white)
    case "I": (.purple, .white)
    case "B": (.pink, .black)
    default: (Color(.systemGray3), .primary)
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
        title?.typeStyle(.body.weight(.medium))

        if title == nil {
          Text(verbatim: MoleculeModel.formulaText(target)).typeStyle(.body.weight(.semibold))
        }

        MoleculeDrawing(
          build: structure, layout: MoleculeModel.layout(structure), selectedId: nil,
          atomLabel: { MoleculeWords.atomLabel($0, in: $1) }, onPress: nil, fitsStructure: true)

        Text(verbatim: MoleculeWords.bondCaption(structure))
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
      .accessibilityValue(Text(verbatim: MoleculeWords.describe(structure)))
    }
  }
}
