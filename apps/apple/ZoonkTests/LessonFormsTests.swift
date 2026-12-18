import XCTest

@testable import Zoonk

@MainActor
final class LessonFormsTests: XCTestCase {
  /// A form prepared on one screen keeps the drawings applied to the others, even when the answer
  /// leaves them out, and the flip lands only once the new form is ready.
  func testPreparingAFormKeepsTheOtherScreensDrawings() async throws {
    let drawing = AppliedFigure(
      changeId: "change", explore: try explore(), form: .diagram, stepId: "other")
    let ready = LessonFormContent.table(.init(headings: ["East", "North"], rows: [["4", "2"]]))
    var sent: [String] = []

    let forms = LessonForms(
      view: LessonPresentation(
        stepId: "first", original: .explorable, lead: .explorable, available: [.table],
        applied: [drawing])
    ) { action, form, _ in
      sent.append("\(action) \(form.rawValue)")
      return action == "prepare"
        ? LessonPresentation(
          stepId: "first", original: .explorable, lead: .explorable, ready: [ready]) : nil
    }

    let table = try XCTUnwrap(forms.entries("first", applied: nil).first { $0.form == .table })
    forms.flip("first", to: table, applied: nil)
    try await waitUntil { sent.count == 2 }

    XCTAssertEqual(sent, ["prepare table", "picked table"])
    XCTAssertEqual(forms.selected("first", applied: nil), "table")
    XCTAssertFalse(forms.showsOriginal("first", applied: nil))
    XCTAssertEqual(forms.readApplied, [drawing])
  }

  func testAFormThatCantBeHadLeavesTheScreenAsItWas() async throws {
    var sent = 0
    let forms = LessonForms(
      view: LessonPresentation(
        stepId: "first", original: .explorable, lead: .explorable, available: [.table])
    ) { _, _, _ in
      sent += 1
      return nil
    }

    let table = try XCTUnwrap(forms.entries("first", applied: nil).first { $0.form == .table })
    forms.flip("first", to: table, applied: nil)
    try await waitUntil { forms.unavailable.contains("first") }

    XCTAssertEqual(sent, 1, "nothing is picked")
    XCTAssertEqual(forms.selected("first", applied: nil), LessonForms.original)
    XCTAssertTrue(forms.showsOriginal("first", applied: nil))
  }

  /// After Apply in a vectors lesson, the buddy's slider drawing is Explore, the near copy that
  /// would share its name leaves, and the lesson's own chart stays one flip away.
  func testAnAppliedSliderDrawingIsExploreAndTheLessonsOwnStays() throws {
    let drawing = AppliedFigure(
      changeId: "change", explore: try explore(), form: .diagram, stepId: "first")
    let forms = LessonForms(
      view: LessonPresentation(
        stepId: "first", original: .diagram, lead: .diagram,
        ready: [.drawing(form: .explorable, explore: try explore())])
    ) { _, _, _ in nil }

    let entries = forms.entries("first", applied: drawing)

    XCTAssertEqual(entries.map(\.key), [LessonForms.original, "diagram"])
    XCTAssertEqual(entries.map(\.shown), [.diagram, .explorable])
    XCTAssertEqual(forms.selected("first", applied: drawing), "diagram")
    XCTAssertFalse(forms.showsOriginal("first", applied: drawing))
  }

  /// Apply puts the drawing on the screen it was asked from; Undo takes it off, even the one the
  /// lesson's read brought.
  func testUndoTakesAnAppliedDrawingOffItsScreen() throws {
    let figures = AppliedFigures()
    let read = AppliedFigure(
      changeId: "change", explore: try explore(), form: .diagram, stepId: "step")

    figures.record(try answer(status: "applied"), stepId: "step")
    XCTAssertEqual(figures.figure(for: "step")?.changeId, "change")

    figures.record(try answer(status: "undone"), stepId: "step")
    XCTAssertNil(figures.figure(for: "step"))
    XCTAssertNil(figures.figure(for: "step", read: [read]))
  }

  private func explore() throws -> ActivityExploreContent {
    try JSONDecoder().decode(
      ActivityExploreContent.self,
      from: Data(#"{"template": "formulaModel", "fields": {}}"#.utf8))
  }

  private func answer(status: String) throws -> Components.Schemas.TeachingChangeDecision {
    try JSONDecoder().decode(
      Components.Schemas.TeachingChangeDecision.self,
      from: Data(
        #"""
        {"change": {"canApply": true, "forms": ["diagram"], "id": "change",
          "reach": ["screen", "lessons"], "status": "\#(status)", "text": "for visuals"},
         "figure": {"content": {"template": "formulaModel", "fields": {}}, "form": "diagram",
          "id": "figure", "status": "ready"},
         "planChange": null}
        """#.utf8))
  }

  private func waitUntil(_ condition: @MainActor () -> Bool) async throws {
    for _ in 0..<100 where !condition() {
      try await Task.sleep(for: .milliseconds(10))
    }

    XCTAssertTrue(condition())
  }
}
