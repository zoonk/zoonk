import SwiftUI

extension ActivityRenderer {
  static let sheet = ActivityRenderer(template: "sheet", answersOnCanvas: true) { context, fields in
    SheetCanvas(context: context, fields: fields)
  }
}

private struct SheetCanvas: View {
  @Environment(\.locale) private var locale
  let context: ActivityCanvasContext
  let fields: SheetFields

  private var checked: Bool { if case .checked = context.phase { true } else { false } }

  private var inputs: [String: Double] {
    if context.answer?.kind == "revealed", let answer = context.check?.numericAnswer {
      return fields.initial.mapValues { _ in answer }
    }
    if let positions = context.answer?.positions, fields.remainder(positions) != nil {
      return positions
    }
    return fields.initial
  }

  private func format(_ amount: Double) -> String {
    if fields.unit == "number" {
      return amount.formatted(.number.locale(locale).precision(.fractionLength(0...2)))
    }
    return amount.formatted(
      .currency(code: fields.unit).locale(locale).precision(.fractionLength(0...2)))
  }

  private func status(_ left: Double) -> String {
    if left < 0 {
      return String(
        localized: "You’re \(format(-left)) over the total.", table: "Activities",
        comment: "The allocation exceeds the available amount.")
    }
    if left > 0 {
      return String(
        localized: "\(format(left)) left to allocate.", table: "Activities",
        comment: "The remaining amount in the plan.")
    }
    return String(
      localized: "You’ve allocated the full amount.", table: "Activities",
      comment: "The plan balances.")
  }

  var body: some View {
    let values = inputs
    let left = fields.remainder(values) ?? 0
    VStack(alignment: .leading, spacing: 20) {
      if checked { allocation(values, left: left) }
      VStack(spacing: 0) {
        Divider()
        if context.preview {
          line(Text("Total", tableName: "Activities", comment: "Amount available in a plan")) {
            Text(verbatim: format(fields.total))
          }
        }
        ForEach(fields.rows) { row in
          if !context.preview || row.edit == nil || row.initial != 0 {
            let value = values[row.id] ?? row.initial
            line(Text(verbatim: row.label)) {
              if let edit = row.edit, !checked, !context.preview {
                ActivityStepper(
                  label: row.label, formatted: format(value), value: value,
                  min: edit.min, max: edit.max, step: edit.step
                ) { amount in
                  var next = inputs
                  next[row.id] = (amount * 100).rounded() / 100
                  context.setAnswer(.controls(next))
                }
              } else {
                Text(verbatim: format(value))
              }
            }.foregroundStyle(row.edit == nil ? Color.mutedForeground : Color(.foreground))
          }
        }
        if context.preview {
          line(
            Text(
              "Left to allocate", tableName: "Activities", comment: "Unassigned part of the total")
          ) { Text(verbatim: format(left)) }
        }
        if checked {
          ForEach(Array((fields.derived ?? []).enumerated()), id: \.offset) { _, item in
            let value = values[item.row] ?? fields.rows.first { $0.id == item.row }?.initial ?? 0
            line(Text(verbatim: item.label)) {
              Text(verbatim: format((value * 100).rounded() * Double(item.periods) / 100))
            }.foregroundStyle(.mutedForeground)
          }
        }
      }
      if !context.preview && !checked { allocation(values, left: left) }
      if !context.preview && (!checked || left != 0) {
        Text(verbatim: status(left)).typeWeight(.medium).announcesStatus(status(left))
      }
    }.typeStyle(.body.monospacedDigit())
  }

  @ViewBuilder private func line(_ label: Text, @ViewBuilder amount: () -> some View) -> some View {
    AccessibilityStack(alignment: .center, spacing: 12, stackedSpacing: 4) {
      label.frame(maxWidth: .infinity, alignment: .leading)
      amount()
    }.padding(.vertical, 6).frame(minHeight: 56)
    Divider()
  }

  private func allocation(_ values: [String: Double], left: Double) -> some View {
    let assigned = values.values.reduce(0, +)
    let used = fields.total - left
    let items = fields.rows.compactMap { row -> (Double, Color)? in
      let value = values[row.id] ?? row.initial
      let share =
        row.edit != nil && assigned > 0 ? value * (assigned + min(left, 0)) / assigned : value
      return share > 0
        ? (
          share,
          row.edit == nil ? Color.mutedForeground.opacity(0.2) : Color(.foreground).opacity(0.65)
        ) : nil
    }
    return GeometryReader { proxy in
      let count = items.count + (left == 0 ? 0 : 1)
      let scale = max(0, proxy.size.width - CGFloat(count - 1) * 2) / max(used, fields.total)
      HStack(spacing: 2) {
        ForEach(Array(items.enumerated()), id: \.offset) { _, part in
          RoundedRectangle(cornerRadius: Radius.sm).fill(part.1).frame(width: part.0 * scale)
        }
        if left > 0 {
          RoundedRectangle(cornerRadius: Radius.sm).strokeBorder(
            .mutedForeground, style: StrokeStyle(dash: [4, 3])
          ).frame(width: left * scale)
        } else if left < 0 {
          RoundedRectangle(cornerRadius: Radius.sm).fill(.vizHighlight).frame(width: -left * scale)
        }
      }
    }.frame(height: 24).accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          "\(format(used)) of \(format(fields.total)) allocated", tableName: "Activities",
          comment: "Allocated and available amounts on the bar"))
  }
}

struct ActivityStepper: View {
  let label: String
  let formatted: String
  let value: Double
  let min: Double
  let max: Double
  let step: Double
  let onChange: (Double) -> Void

  var body: some View {
    HStack(spacing: 0) {
      change(-step, disabled: value <= min)
      Text(verbatim: formatted).typeWeight(.medium).frame(minWidth: 76)
        .accessibilityLabel(Text(verbatim: label)).accessibilityValue(Text(verbatim: formatted))
      change(step, disabled: value >= max)
    }.overlay { RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(Color.border) }
  }

  private func change(_ delta: Double, disabled: Bool) -> some View {
    Button {
      onChange(value + delta)
    } label: {
      Image(systemName: delta > 0 ? "plus" : "minus").frame(width: 44, height: 44).contentShape(
        Rectangle())
    }.buttonStyle(.plain).disabled(disabled)
      .accessibilityLabel(
        delta > 0
          ? Text(
            "Increase \(label)", tableName: "Activities",
            comment: "Increase a plan row by one step")
          : Text(
            "Decrease \(label)", tableName: "Activities",
            comment: "Decrease a plan row by one step"))
  }

}
