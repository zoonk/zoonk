import SwiftUI

private typealias Fields = Components.Schemas.TableView
private typealias Piece = Components.Schemas.TablePiece
private typealias Slot = Components.Schemas.TableSlot

extension ActivityRenderer {
  static let fillTable = ActivityRenderer(template: "fillTable", answersOnCanvas: true) {
    (context: ActivityCanvasContext, fields: Fields) in
    FillTableActivity(context: context, fields: fields)
  }
}

func tableComplete(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
  guard let fields = try? content.fields(as: Fields.self), let pairs = answer.pairs else {
    return false
  }
  return fields.grid.flatMap { $0 }.compactMap(\.id).allSatisfy { pairs[$0] != nil }
}

private struct FillTableActivity: View {
  let context: ActivityCanvasContext
  let fields: Fields
  @State private var selected: String?
  @ActivityState("amount") private var input = ""
  @Environment(\.locale) private var locale
  private var pairs: [String: String] { context.answer?.pairs ?? [:] }
  private var checked: Bool { context.result != nil }
  private var active: String? {
    if let selected { return selected }

    let empty = fields.grid.joined().first { (slot: Slot) -> Bool in
      guard slot.unit == nil, let id = slot.id else { return false }
      return pairs[id] == nil
    }

    return empty?.id
  }
  private var receipt: Bool { fields.arrangement == .receipt }
  private var paired: Bool { fields.arrangement == .pairs }
  private var groups: Bool { fields.arrangement == .bills }
  private func set(_ id: String, _ value: String?) {
    var next = pairs
    next[id] = value
    context.setAnswer(.assignment(next))
  }
  var body: some View {
    VStack(spacing: 16) {
      if !fields.title.isEmpty && !receipt {
        Text(verbatim: fields.title).bold().frame(maxWidth: .infinity, alignment: .leading)
      }
      VStack(spacing: 8) {
        if receipt {
          HStack {
            Text(verbatim: fields.facts[0].label).frame(maxWidth: .infinity, alignment: .leading)
            piece(fields.facts[0])
          }.padding(.horizontal, 8)
          VStack(spacing: 4) {
            ForEach(fields.facts.indices.dropFirst(), id: \.self) { i in
              let fact = fields.facts[i]
              HStack {
                Text(verbatim: fact.label.isEmpty ? fields.title : fact.label).fontWeight(
                  fact.label.isEmpty ? .semibold : .regular
                ).frame(maxWidth: .infinity, alignment: .leading)
                piece(fact).frame(maxWidth: 112)
              }
            }
          }.padding(8).background(Color.boxBackground, in: .rect(cornerRadius: Radius.xl))
        } else {
          ForEach(fields.facts.indices, id: \.self) { i in
            let fact = fields.facts[i]
            if (!paired || i.isMultiple(of: 2)) && (!groups || fact.id == nil) {
              HStack(spacing: 8) {
                Text(verbatim: fact.label).frame(
                  maxWidth: paired ? 60 : .infinity, alignment: .leading)
                piece(fact)
                if paired { piece(fields.facts[i + 1]) }
              }
            }
          }
        }
        if groups {
          HStack(spacing: 8) {
            ForEach(fields.facts.filter { $0.id != nil }, id: \.id) { fact in
              VStack {
                Text(verbatim: fact.label)
                piece(fact)
              }
            }
          }
        }
      }
      VStack(spacing: 8) {
        if fields.spreadsheet {
          HStack {
            Color.clear.frame(width: 16, height: 1)
            ForEach((fields.grid.first ?? []).indices, id: \.self) { i in
              Text(verbatim: letters[i]).frame(maxWidth: .infinity)
            }
          }.foregroundStyle(.secondary).font(.caption.monospaced())
        }
        ForEach(fields.grid.indices, id: \.self) { r in
          HStack(spacing: 8) {
            if fields.spreadsheet {
              Text(verbatim: String(r + 1)).frame(width: 16).foregroundStyle(.secondary).font(
                .caption.monospaced())
            }
            ForEach(fields.grid[r].indices, id: \.self) { i in
              slot(fields.grid[r][i], row: r, column: i)
            }
          }
        }
      }
      if !fields.extras.isEmpty {
        HStack { ForEach(fields.extras, id: \.id) { piece($0) } }
      }
    }.font(.subheadline).monospacedDigit().buttonStyle(.plain).disabled(context.preview || checked)
  }
  private let letters = ["A", "B", "C"]
  @ViewBuilder private func piece(_ p: Piece) -> some View {
    if let id = p.id {
      let used = pairs.values.contains(id)
      let label = Text(verbatim: p.text).fontWeight(.medium).padding(.horizontal, 4).frame(
        maxWidth: .infinity, minHeight: 44
      ).contentShape(.accessibility, .rect)
      if used || checked {
        label.foregroundStyle(used ? Color.secondary : .primary)
      } else {
        Button {
          if let active {
            set(active, id)
            selected = nil
          }
        } label: {
          label.activityBox()
        }.disabled(active == nil)
      }
    } else {
      Text(verbatim: p.text).bold()
    }
  }
  private func minor(_ raw: String) -> String? {
    let number = raw.replacingOccurrences(of: ",", with: ".")
    guard number.wholeMatch(of: /^-?[0-9]{1,7}(?:\.[0-9]{0,2})?$/) != nil,
      let amount = Decimal(string: number, locale: Locale(identifier: "en_US_POSIX"))
    else { return nil }
    return NSDecimalNumber(decimal: amount * 100).stringValue
  }
  private func value(_ id: String, unit: String?) -> String {
    guard let raw = pairs[id] else { return "" }
    if let unit, let cents = Int(raw) {
      return unit + " " + (Decimal(cents) / 100).formatted(.number.grouping(.never).locale(locale))
    }
    return (fields.facts + fields.extras).first { $0.id == raw }?.text ?? ""
  }
  @ViewBuilder private func slot(_ slot: Slot, row: Int, column: Int) -> some View {
    if let id = slot.id {
      let label =
        fields.grid.prefix(row).reversed().compactMap { $0[column].text }.first { !$0.isEmpty }
        ?? ""
      let position = letters[column] + String(row + 1) + " " + label
      let shown = value(id, unit: slot.unit)
      if let unit = slot.unit, !checked {
        HStack {
          Text(verbatim: unit).foregroundStyle(.secondary)
          TextField(
            "",
            text: Binding(
              get: { input.isEmpty ? String(shown.dropFirst(unit.count + 1)) : input },
              set: {
                input = $0
                set(id, minor($0))
              })
          )
          .keyboardType(.decimalPad).accessibilityLabel(Text(verbatim: position))
          if input.isEmpty && shown.isEmpty {
            Image(systemName: "keyboard").foregroundStyle(.secondary).accessibilityHidden(true)
          }
        }.padding(.horizontal, 8).frame(maxWidth: .infinity, minHeight: 48).activityBox()
      } else if let key = context.result?.expectedPairs {
        let right = key[id] == pairs[id]
        HStack(spacing: 2) {
          Text(verbatim: shown)
          Image(systemName: right ? "checkmark" : "xmark").foregroundStyle(
            right ? Color.successText : .destructiveText
          )
          .accessibilityLabel(
            right
              ? Text("Correct answer", tableName: "Player") : Text("Incorrect", tableName: "Player")
          )
        }.padding(.horizontal, 3).frame(maxWidth: .infinity, minHeight: 48).answerSurface(
          right ? .right : .wrong
        )
        .accessibilityElement(children: .combine).accessibilityHint(Text(verbatim: position))
      } else {
        Button {
          selected = id
          set(id, nil)
        } label: {
          Group {
            if shown.isEmpty {
              Image(systemName: "plus").foregroundStyle(Color.vizAccent).opacity(
                active == id ? 1 : 0)
            } else {
              Text(verbatim: shown)
            }
          }.frame(maxWidth: .infinity, minHeight: 48)
            .background(
              shown.isEmpty && active != id ? Color.clear : .boxBackground,
              in: .rect(cornerRadius: Radius.xl)
            )
            .overlay {
              RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(
                active == id ? Color.vizAccent : .secondary.opacity(0.5),
                style: StrokeStyle(
                  lineWidth: active == id ? 2 : 1,
                  dash: shown.isEmpty && active != id ? [4, 3] : []))
            }
        }.accessibilityLabel(Text(verbatim: position + " " + shown)).accessibilityAddTraits(
          active == id ? .isSelected : [])
      }
    } else {
      Text(verbatim: slot.text).fontWeight(.semibold).frame(maxWidth: .infinity).padding(
        .vertical, 4)
    }
  }
}
