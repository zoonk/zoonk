import Foundation
import XCTest

@testable import Zoonk

final class ChartsCanvasModelTests: XCTestCase {
  func testMeasuresChartSpans() throws {
    let fields: ChartReaderFields = try decode(
      """
      {"points":[{"x":1960,"y":317},{"x":1970,"y":326},{"x":2010,"y":390},{"x":2020,"y":414}],
       "spans":[{"from":1960,"id":"early","label":"1960 to 1970","to":1970},
                {"from":2010,"id":"late","label":"2010 to 2020","to":2020}],
       "statistic":"change","xLabel":"Year","yLabel":"CO₂ (ppm)"}
      """)

    XCTAssertEqual(fields.spans.map(fields.measure), [9, 24])
    XCTAssertTrue(fields.hasPlainX)
  }

  /// sin(2 × 60°) is sin(2 × 30°), so at 60° the ball lands where it started, apart from a
  /// double's last digit; the mirror what-if lands there too.
  func testFormulaModelReadsChangesOffTheShownReadouts() throws {
    let fields: FormulaModelFields = try decode(
      """
      {"events":[{"label":"Mirror the angle","name":"mirror"}],
       "outputs":[{"formula":"speed^2 * sin(rad(2 * angle + 60 * mirror)) / 9.81","id":"distance","label":"Lands at","unit":"m"}],
       "variables":[{"initial":30,"label":"Launch angle","max":90,"min":0,"name":"angle","step":1,"unit":"°"},
                    {"initial":20,"label":"Speed","max":30,"min":5,"name":"speed","step":1,"unit":"m/s"}]}
      """)
    let view = { (angle: Double, mirror: Double) in
      FormulaModelView(
        fields: fields, axis: fields.variables[0], charted: fields.outputs[0],
        sliders: ["angle": angle, "speed": 20], events: ["mirror": mirror])
    }

    XCTAssertNil(view(45, 0).readouts()[0].note, "The slider's label already says what moved")
    XCTAssertNil(view(90, 0).readouts()[0].note)
    XCTAssertNil(view(30, 1).delta)
    XCTAssertNil(view(30, 1).readouts()[0].note, "The what-if left the reading where it was")

    let mirrored = try XCTUnwrap(view(15, 1).readouts()[0].note)
    let unmirrored = 20 * 20 * sin(Double.pi / 6) / 9.81
    XCTAssertTrue(mirrored.hasPrefix(ActivityNumberFormat.format(unmirrored, unit: "m")))
  }

  func testAWhatIfUsesTheShownReadingsForTheBeforeLineAndChange() throws {
    func view(_ resistance: Double, volts: Int = 1) throws -> FormulaModelView {
      let fields: FormulaModelFields = try decode(
        """
        {"events":[{"label":"Add a cell","name":"cell"}],
         "outputs":[{"formula":"(6 + \(volts) * cell) / R","id":"current","label":"Current","unit":"A"}],
         "variables":[{"initial":30,"label":"Total resistance","max":30,"min":6,"name":"R","step":2,"unit":"Ω"}]}
        """)
      return FormulaModelView(
        fields: fields, axis: fields.variables[0], charted: fields.outputs[0],
        sliders: ["R": resistance], events: ["cell": 1], places: 1)
    }

    let original = try view(18, volts: 3)
    let first = try XCTUnwrap(original.readouts().first)
    XCTAssertEqual(first.value, ActivityNumberFormat.format(0.5, unit: "A"))
    XCTAssertEqual(first.note, "\(ActivityNumberFormat.format(0.3, unit: "A")) before")
    XCTAssertEqual(original.delta?.amount, 0.2)

    let changed = try view(12)
    let readout = try XCTUnwrap(changed.readouts().first)
    XCTAssertEqual(readout.value, ActivityNumberFormat.format(0.6, unit: "A"))
    XCTAssertEqual(readout.note, "\(ActivityNumberFormat.format(0.5, unit: "A")) before")
    XCTAssertEqual(changed.delta?.amount, 0.1)
    XCTAssertEqual(changed.delta?.digits, 1)
    let unchanged = try view(22)
    XCTAssertNil(unchanged.delta)
    XCTAssertNil(unchanged.readouts().first?.note)
  }

  func testPatternTableEndingsAndGrading() throws {
    let fields: PatternTableFields = try decode(
      """
      {"choices":["áis","éis","ís","en"],"modelWord":"hablar","newWord":"comer",
       "rows":[{"answer":"como","blank":false,"label":"yo","model":"hablo"},
               {"answer":"coméis","blank":true,"label":"vosotros","model":"habláis"},
               {"answer":"comen","blank":true,"label":"ellos","model":"hablan"}]}
      """)

    XCTAssertEqual(fields.expected, ["1": "éis", "2": "en"])
    XCTAssertEqual(fields.stem(fields.rows[1]), "com")
    XCTAssertEqual(PatternTableFields.commonStem(["hablo", "hablas", "habla"]), "habl")
    XCTAssertEqual(fields.nextOpenBlank(after: nil, filled: [:]), 1)
    XCTAssertEqual(fields.nextOpenBlank(after: 1, filled: ["1": "éis"]), 2)
    XCTAssertNil(fields.nextOpenBlank(after: 2, filled: ["1": "éis", "2": "en"]))

    XCTAssertTrue(
      fields.grade(
        try ActivityAnswer(encoding: PatternTableAnswer(pairs: ["1": "éis", "2": "en"]))))
    XCTAssertFalse(
      fields.grade(
        try ActivityAnswer(encoding: PatternTableAnswer(pairs: ["1": "áis", "2": "en"]))))
    XCTAssertFalse(
      fields.grade(try ActivityAnswer(encoding: PatternTableAnswer(pairs: ["1": "éis"]))))
  }

  private func decode<Value: Decodable>(_ json: String) throws -> Value {
    try JSONDecoder().decode(Value.self, from: Data(json.utf8))
  }
}
