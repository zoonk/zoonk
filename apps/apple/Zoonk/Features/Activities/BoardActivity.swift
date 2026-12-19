import SwiftUI

extension ActivityRenderer {
  static let board = ActivityRenderer(
    template: BoardFields.template, preview: { _ in true }, panel: false,
    advanceTitle: LocalizedStringResource(
      "Advance one day", table: "Activities",
      comment: "Move the work on the board forward by one day"),
    resultTitle: { (fields: BoardFields, _) in
      String(
        localized: "Finished in \(fields.days) days", table: "Activities",
        comment: "Heading above the orders finished after this many days")
    },
    canvas: { context, fields in
      if let run = fields.read(context.answer) {
        BoardCanvas(context: context, fields: fields, run: run)
      }
    })
}

private struct BoardCanvas: View {
  let context: ActivityCanvasContext
  let fields: BoardFields
  let run: BoardFields.Run

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if case .checked = context.phase {
        Divider()
        HStack(alignment: .top, spacing: 12) {
          if let previous = run.previous {
            result(fields.play(limit: previous, day: fields.days))
          }
          result(run)
          if run.previous == nil { Color.clear.frame(maxWidth: .infinity).frame(height: 1) }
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
    }.typeStyle(.note.monospacedDigit())
  }

  private var noLimit: String {
    String(localized: "No limit", table: "Activities", comment: "All cards can be in progress")
  }

  private func result(_ finished: BoardFields.Run) -> some View {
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
      cards(finished.done, showProgress: false)
    }.frame(maxWidth: .infinity, alignment: .leading)
  }

  private var columns: some View {
    let names = [fields.columns.waiting, fields.columns.active, fields.columns.done]
    let groups = [
      run.progress.indices.filter { run.progress[$0] == 0 },
      run.progress.indices.filter { run.progress[$0] > 0 && run.progress[$0] < 1 }, run.done,
    ]
    return VStack(spacing: 8) {
      HStack(alignment: .bottom, spacing: 8) {
        ForEach(names.indices, id: \.self) { index in
          HStack(alignment: .lastTextBaseline, spacing: 4) {
            Text(verbatim: names[index]).foregroundStyle(.mutedForeground)
            Spacer(minLength: 0)
            Text(verbatim: groups[index].count.formatted()).typeWeight(.medium)
          }.frame(maxWidth: .infinity).accessibilityElement(children: .combine)
        }
      }
      Divider()
      HStack(alignment: .top, spacing: 8) {
        ForEach(names.indices, id: \.self) { index in
          cards(groups[index], showProgress: true)
            .accessibilityElement(children: .contain).accessibilityLabel(
              Text(verbatim: names[index]))
        }
      }.frame(minHeight: CGFloat(fields.cards.count * 48 - 8), alignment: .top)
    }
  }

  private func cards(_ indices: [Int], showProgress: Bool) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(indices, id: \.self) { index in
        let fraction = run.progress[index]
        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: fields.cards[index].label)
          if showProgress && fraction > 0 && fraction < 1 {
            ProgressView(value: fraction).tint(Color(.foreground).opacity(0.7))
          }
        }.padding(.horizontal, 8).padding(.vertical, 6).frame(
          maxWidth: .infinity, minHeight: 40, alignment: .leading
        )
        .background(Color.muted, in: RoundedRectangle(cornerRadius: Radius.xl))
        .accessibilityElement(children: .combine)
      }
    }.frame(maxWidth: .infinity, alignment: .leading)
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
