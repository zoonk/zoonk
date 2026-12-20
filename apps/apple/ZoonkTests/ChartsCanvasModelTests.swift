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

    XCTAssertEqual(fields.measure("late"), 24)
    XCTAssertEqual(fields.measure("early"), 9)
    XCTAssertEqual(fields.measure(nil), 9)
    XCTAssertTrue(fields.hasPlainX)
  }

  func testDistributionSharesAndHandleStep() throws {
    let fields: DistributionExplorerFields = try decode(
      """
      {"distribution":{"kind":"normal","mean":100,"sd":15},"handles":{"from":90,"to":110},
       "target":{"from":70,"to":130},"unit":"IQ points","valueLabel":"IQ score"}
      """)

    XCTAssertEqual(
      DistributionModel.percent(fields.distribution, fields.target), 95.44998742254873,
      accuracy: 1e-9)

    let domain = DistributionModel.domain(fields)
    XCTAssertEqual(domain, 47.5...152.5)
    let step = DistributionModel.step(fields, domain: domain)
    XCTAssertEqual(step, 5)
    XCTAssertEqual(DistributionModel.snapped(domain, step: step), 45...155)
  }

  func testDistributionShareWithAWholeNumberAnswer() {
    let check = ActivityCheck.numeric(
      question: "What percent?", answer: 50, tolerance: .init(kind: .absolute, value: 0.01),
      unit: "%", explanation: "", inputs: nil, output: nil)
    let share = DistributionModel.percent(.uniform(min: 0, max: 370), .init(from: 93, to: 277))
    XCTAssertEqual(DistributionModel.percentText(share, check: check, places: nil), "49.73%")
  }

  func testNumberLineStopsAndTicks() throws {
    let fields: NumberLineFields = try decode(
      """
      {"label":"Temperature","max":6,"min":-5,"moves":[{"by":3},{"by":5}],"start":-3,"step":1,"unit":"°C"}
      """)

    XCTAssertEqual(fields.stops, [-3, 0, 5])
    XCTAssertEqual(fields.landing, 5)
    XCTAssertEqual(fields.ticks.count, 12)
    XCTAssertTrue(fields.ticks.allSatisfy(\.isLabelled))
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

  func testAreaModelSplitsKeepTheirParts() {
    let side = AreaModelSide(.init(label: nil, parts: [20, 3], total: 23))
    XCTAssertEqual(side.cuts, [20])
    XCTAssertEqual(side.step, 1)
    XCTAssertEqual(side.moving(0, to: 10.4).parts, [10, 13])
    XCTAssertEqual(side.moving(0, to: 30).parts, [22, 1], "A part never vanishes")

    let halves = AreaModelSide(.init(label: nil, parts: [1.5, 2.5], total: 4))
    XCTAssertEqual(halves.step, 0.5)
  }

  func testUnitCircleStepsAndAngles() throws {
    XCTAssertEqual(UnitCircleAngle.step([0, 30]), 5)
    XCTAssertEqual(UnitCircleAngle.step([0, 32]), 1)
    XCTAssertEqual(UnitCircleAngle.step([0, 32.5]), 0.5)
    XCTAssertEqual(UnitCircleAngle.piFraction(150), "5π/6")
    XCTAssertEqual(UnitCircleAngle.piFraction(360), "2π")
    XCTAssertEqual(UnitCircleAngle.piFraction(180), "π")
    XCTAssertNil(UnitCircleAngle.piFraction(50))

    let fields: UnitCircleFields = try decode(
      """
      {"angleUnit":"degrees","frame":"A seat.","show":["sin","tan"],"startAngle":0}
      """)
    XCTAssertEqual(fields.value(.sin, degrees: 30)!, 0.5, accuracy: 1e-12)
    XCTAssertEqual(fields.value(.sin, degrees: 360), 0, "Not what rounding π leaves")
    XCTAssertEqual(fields.value(.tan, degrees: 180), 0)
    XCTAssertNil(fields.value(.cos, degrees: 30), "Not shown")
    XCTAssertNil(fields.value(.tan, degrees: 90), "Undefined")
  }

  private func decode<Value: Decodable>(_ json: String) throws -> Value {
    try JSONDecoder().decode(Value.self, from: Data(json.utf8))
  }
}
