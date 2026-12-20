import SwiftUI

extension ActivityRenderer {
  static let board = ActivityRenderer(
    template: BoardFields.template, panel: false,
    advanceTitle: LocalizedStringResource(
      "Advance one day", table: "Activities",
      comment: "Move the work on the board forward by one day"),
    count: { content, answer in
      guard case .place(let board) = try? content.fields(as: BoardFields.self),
        let pairs = answer.pairs, board.cards.count > 1
      else { return nil }
      let right = board.cards.enumerated().filter { index, card in
        card.accepts.contains { $0.rawValue == pairs[String(index)] }
      }.count
      return right < board.cards.count ? (right, board.cards.count) : nil
    },
    resultTitle: { (fields: BoardFields, _) in
      guard case .run(let fields) = fields else { return nil }
      return String(
        localized: "Finished in \(fields.days) days", table: "Activities",
        comment: "Heading above the orders finished after this many days")
    },
    explain: { (checked: ActivityChecked, fields: BoardFields) in
      guard case .place(let board) = fields, !checked.isCorrect else { return nil }
      return AnyView(PlacementCorrections(fields: board, pairs: checked.answer?.pairs ?? [:]))
    },
    canvas: { context, fields in
      switch fields {
      case .place(let board): PlacementBoard(context: context, fields: board)
      case .run(let fields):
        if let run = fields.read(context.answer) {
          BoardCanvas(context: context, fields: fields, run: run)
        }
      }
    })
}

private struct BoardCanvas: View {
  let context: ActivityCanvasContext
  let fields: BoardRun
  let run: BoardRun.Run

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if case .checked = context.phase {
        Divider()
        BoardSections(count: 2, spacing: 12, words: fields.cards.map(\.label)) {
          HStack(alignment: .top, spacing: 12) {
            if let previous = run.previous {
              result(fields.play(limit: previous, day: fields.days))
            }
            result(run)
            if run.previous == nil { Color.clear.frame(maxWidth: .infinity).frame(height: 1) }
          }
        } stacked: {
          VStack(alignment: .leading, spacing: 16) {
            if let previous = run.previous {
              result(fields.play(limit: previous, day: fields.days))
            }
            result(run)
          }
        }
      } else {
        if !context.preview {
          let day = String(
            localized: "Day \(run.day) of \(fields.days)", table: "Activities",
            comment: "Current day on the practice board")
          Text(verbatim: day).foregroundStyle(.mutedForeground).announcesStatus(day)
        }
        columns
        if !context.preview { limit }
      }
    }.typeStyle(.body.monospacedDigit())
  }

  private var noLimit: String {
    String(localized: "No limit", table: "Activities", comment: "All cards can be in progress")
  }

  private func result(_ finished: BoardRun.Run) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(
        verbatim: finished.limit == fields.cards.count
          ? noLimit
          : String(
            localized: "Limit of \(finished.limit)", table: "Activities",
            comment: "Maximum jobs in progress during this run")
      )
      .foregroundStyle(.mutedForeground)
      BigQuantity(finished.done.count.formatted())
      ForEach(finished.done, id: \.self) { index in BoardCard(label: fields.cards[index].label) }
    }.frame(maxWidth: .infinity, alignment: .leading)
  }

  private var columns: some View {
    let groups = [
      run.progress.indices.filter { run.progress[$0] == 0 },
      run.progress.indices.filter { run.progress[$0] > 0 && run.progress[$0] < 1 }, run.done,
    ]
    return BoardColumns(
      names: fields.columns, groups: groups, labels: fields.cards.map(\.label),
      height: CGFloat(fields.cards.count * 48 - 8)
    ) { index in
      BoardCard(label: fields.cards[index].label, progress: run.progress[index])
    }
  }
  private var limit: some View {
    let label = String(
      localized: "Limit in “\(fields.columns.active)”", table: "Activities",
      comment: "Upper limit for work in the named column")
    let value = run.limit == fields.cards.count ? noLimit : run.limit.formatted()
    return VStack(spacing: 8) {
      Divider()
      AccessibilityStack(alignment: .center, spacing: 8, stackedSpacing: 8) {
        Text(verbatim: label).frame(maxWidth: .infinity, alignment: .leading)
        let next = fields.changeLimit(run)
        let change = { if let next { context.setAnswer(next) } }
        ActivityStepper(
          label: label, value: value,
          decrease: next != nil && run.limit == fields.limits.high ? change : nil,
          increase: next != nil && run.limit == fields.limits.low ? change : nil)
      }
      Divider()
    }
  }

}

/// Side by side only while the longest word on the board's cards and headings fits a column on
/// one line; otherwise one under the other, so no word on a card ever breaks.
private struct BoardSections<Columns: View, Stacked: View>: View {
  let count: Int
  let spacing: CGFloat
  let words: [String]
  @ViewBuilder let columns: Columns
  @ViewBuilder let stacked: Stacked

  @State private var longest: CGFloat = 0
  /// A card's sides and the mark beside its label.
  @ScaledMetric(relativeTo: .subheadline) private var cardRoom = 16 + 18.0

  var body: some View {
    let least = CGFloat(count) * (longest + cardRoom) + CGFloat(count - 1) * spacing
    ViewThatFits(in: .horizontal) {
      columns.frame(minWidth: least, idealWidth: least, maxWidth: .infinity)
      stacked
    }
    .background {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(Set(words.flatMap { $0.split(whereSeparator: \.isWhitespace) })), id: \.self)
        {
          Text(verbatim: String($0)).fixedSize()
        }
      }
      .fixedSize()
      .hidden()
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { longest = $0 }
    }
  }
}

private struct BoardColumns<Face: View>: View {
  let names: BoardFields.Columns
  let groups: [[Int]]
  /// Every card's label on the board, wherever it is, so the columns don't change as cards move.
  let labels: [String]
  var height: CGFloat?
  var move: ((BoardFields.Stage) -> Void)?
  @ViewBuilder let face: (Int) -> Face
  private let stages = BoardFields.Stage.allCases
  var body: some View {
    BoardSections(count: stages.count, spacing: 8, words: labels + stages.map { names[$0] }) {
      VStack(spacing: 8) {
        HStack(alignment: .bottom, spacing: 8) {
          ForEach(stages.indices, id: \.self) { index in heading(index) }
        }
        Divider()
        HStack(alignment: .top, spacing: 8) {
          ForEach(stages.indices, id: \.self) { index in cards(index) }
        }.frame(minHeight: height, alignment: .top)
      }
    } stacked: {
      VStack(spacing: 16) {
        ForEach(stages.indices, id: \.self) { index in
          VStack(spacing: 8) {
            heading(index)
            Divider()
            cards(index)
          }
        }
      }
    }
  }

  @ViewBuilder private func heading(_ index: Int) -> some View {
    let heading = HStack(alignment: .lastTextBaseline, spacing: 4) {
      Text(verbatim: names[stages[index]]).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      Text(verbatim: groups[index].count.formatted()).typeWeight(.medium)
    }.padding(.horizontal, height == nil ? 8 : 0).frame(
      maxWidth: .infinity, minHeight: height == nil ? 44 : nil)
    if let move {
      Button {
        move(stages[index])
      } label: {
        heading.background(Color.vizAccentSoft, in: RoundedRectangle(cornerRadius: Radius.xl))
          .overlay(
            RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(
              Color.vizAccent, style: StrokeStyle(lineWidth: 1, dash: [4, 2])))
      }.buttonStyle(.plain)
    } else {
      heading.foregroundStyle(.mutedForeground).accessibilityElement(children: .combine)
    }
  }

  private func cards(_ index: Int) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(groups[index], id: \.self) { job in face(job) }
    }.frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .contain)
      .accessibilityLabel(Text(verbatim: names[stages[index]]))
  }
}
private struct BoardCard: View {
  let label: String
  var progress: Double?
  var state: String?
  var correct: Bool?
  var selected = false
  var pick: (() -> Void)?
  var body: some View {
    let content = VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: 4) {
        Text(verbatim: label).fixedSize(horizontal: false, vertical: true)
        if let correct {
          Image(systemName: correct ? "checkmark" : "xmark").foregroundStyle(
            correct ? Color.successText : .destructiveText
          )
          .accessibilityLabel(
            correct
              ? Text("Correct answer", tableName: "Player") : Text("Incorrect", tableName: "Player")
          )
          .accessibilityRemoveTraits(.isSelected)
        } else if pick != nil && state == nil {
          Image(systemName: "checkmark").hidden()
        }
      }
      if let state {
        Text(verbatim: state).fixedSize(horizontal: false, vertical: true).foregroundStyle(
          .mutedForeground)
      }
      if let progress, progress > 0 && progress < 1 {
        ProgressView(value: progress).tint(Color(.foreground).opacity(0.7))
      }
    }.padding(.horizontal, 8).padding(.vertical, 6).frame(
      maxWidth: .infinity, minHeight: pick == nil && correct == nil ? 40 : 44, alignment: .leading
    )
    .background(Color.muted, in: RoundedRectangle(cornerRadius: Radius.xl))
    .overlay(
      RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(
        selected ? Color.vizAccent : .clear, lineWidth: 2)
    )
    .accessibilityElement(children: .combine)
    if let pick {
      Button(action: pick) { content }.buttonStyle(.plain).accessibilityAddTraits(
        selected ? .isSelected : [])
    } else {
      content
    }
  }
}
private struct PlacementBoard: View {
  let context: ActivityCanvasContext
  let fields: BoardFields.Placement
  @ActivityState("picked") private var picked: Int? = nil
  private var checked: Bool { if case .checked = context.phase { true } else { false } }
  private var editable: Bool { !checked && !context.preview }
  private var pairs: [String: String] { context.answer?.pairs ?? [:] }
  private func move(_ stage: BoardFields.Stage) {
    guard let picked else { return }
    var next = pairs
    next[String(picked)] = stage.rawValue
    self.picked = nil
    context.setAnswer(.assignment(next))
  }
  private func card(_ index: Int) -> some View {
    let item = fields.cards[index]
    let stage = pairs[String(index)]
    return BoardCard(
      label: item.label, state: stage == nil ? item.state : nil,
      correct: checked ? item.accepts.contains { $0.rawValue == stage } : nil,
      selected: editable && picked == index,
      pick: editable ? { picked = picked == index ? nil : index } : nil)
  }
  private var groups: [[Int]] {
    BoardFields.Stage.allCases.map { stage in
      fields.cards.indices.filter { pairs[String($0)] == stage.rawValue }
    }
  }

  private var destination: ((BoardFields.Stage) -> Void)? {
    guard editable, picked != nil else { return nil }
    return { stage in move(stage) }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      BoardColumns(
        names: fields.columns, groups: groups, labels: fields.cards.map(\.label), move: destination
      ) { index in
        card(index)
      }
      if editable, let picked, fields.cards.indices.contains(picked), pairs[String(picked)] != nil {
        Text(verbatim: fields.cards[picked].state).foregroundStyle(.mutedForeground)
      }
      VStack(spacing: 8) {
        ForEach(fields.cards.indices, id: \.self) { index in
          if pairs[String(index)] == nil { card(index) }
        }
      }
      if context.showsDebrief {
        PlacementCorrections(fields: fields, pairs: pairs)
      }
    }.typeStyle(.body.monospacedDigit())
  }
}

private struct PlacementCorrections: View {
  let fields: BoardFields.Placement
  let pairs: [String: String]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(fields.cards.indices, id: \.self) { index in correction(index) }
    }.typeStyle(.body)
  }

  @ViewBuilder private func correction(_ index: Int) -> some View {
    let item = fields.cards[index]
    if !item.accepts.contains(where: { $0.rawValue == pairs[String(index)] }) {
      Divider()
      let target = item.accepts.map { fields.columns[$0] }.joined(separator: " / ")
      let title = Text(verbatim: "\(item.label) → \(target)").bold()
      Text("\(title) \(item.reason)")
    }
  }
}
