import SwiftUI

struct LessonFigureView: View {
  nonisolated static func table(_ content: ActivityExploreContent)
    -> Components.Schemas.TutorFigureContentTable.FieldsPayload?
  {
    guard
      let table = try? content.fields(
        as: Components.Schemas.TutorFigureContentTable.FieldsPayload.self),
      table.rows.allSatisfy({ $0.count == table.headings.count })
    else { return nil }
    return table
  }

  nonisolated static func workedSteps(_ content: ActivityExploreContent)
    -> Components.Schemas.TutorFigureContentWorkedSteps.FieldsPayload?
  {
    try? content.fields(as: Components.Schemas.TutorFigureContentWorkedSteps.FieldsPayload.self)
  }

  @Environment(\.activityRenderers) private var renderers
  let content: ActivityExploreContent

  var body: some View {
    switch content.template {
    case "table":
      if let table = Self.table(content) {
        RichTable(
          header: table.headings, alignments: table.headings.map { _ in .leading }, rows: table.rows
        ) { LessonRichText.typeset($0) }
      }
    case "workedSteps":
      if let worked = Self.workedSteps(content) {
        NumberedRows(worked.steps, divided: false) { step in
          LessonRichText(step)
        }
      }
    default:
      if let renderer = renderers.renderer(for: content.template) {
        renderer.canvas(
          ActivityCanvasContext(
            template: content.template, payload: content.payload, check: nil, phase: .explore,
            answer: nil, setAnswer: { _ in }, complete: { _ in }, data: content.data,
            baseMap: content.baseMap, codeLanguage: content.codeLanguage,
            score: content.score))
      }
    }
  }
}
