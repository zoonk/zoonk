import Foundation
import XCTest

@testable import ZoonkCore

/// Expected values are what main's TypeScript computes for the same inputs, so the app's readouts
/// agree with grading.
final class ChartsActivitiesTests: XCTestCase {
  func testReadsPatternFormulasBeforeEvaluatingExamples() {
    let cases: [(String, [String], PatternFormula.Reading)] = [
      ("5(p + 2)", ["p"], .readable),
      ("=A1*(1+B1)", ["A1", "B1"], .readable),
      ("=A1(1+B1)", ["A1", "B1"], .unreadable(readUpTo: "=A1")),
      ("=A1(", ["A1", "B1"], .unreadable(readUpTo: "=A1")),
      ("  =A1*(1+B1))  ", ["A1", "B1"], .unreadable(readUpTo: "=A1*(1+B1)")),
      ("=A1B1", ["A1", "B1"], .unknownName("A1B1")),
      ("5(x + 2)", ["p"], .unknownName("x")),
      ("z+a", ["p"], .unknownName("a")),
      ("5*(p + 2", ["p"], .openBracket),
      ("5(p + 2))", ["p"], .unreadable(readUpTo: "5(p + 2)")),
      ("5 3", ["p"], .unreadable(readUpTo: "5")),
      ("5 + $", ["p"], .unreadable(readUpTo: "5 +")),
      ("$", ["p"], .unreadable(readUpTo: "")),
      ("5 +", ["p"], .unfinished),
      ("=", ["p"], .unfinished),
      ("sqrt(-1) + p", ["p"], .readable),
    ]

    for (source, names, expected) in cases {
      XCTAssertEqual(PatternFormula.readFormula(source, names: names), expected, source)
    }
  }

  func testTestsWrittenPatternFormulasOnEachExample() {
    let formula = PatternTesterFields.Formula(
      task: "", hints: [],
      examples: [
        .init(inputs: [.init(name: "p", value: 3)], output: 25),
        .init(inputs: [.init(name: "p", value: 8)], output: 50),
      ],
      solution: "5(p + 2)", tolerance: .init(kind: .absolute, value: 0))
    let passing = ["5*(p+2)", "=5*(p+2)", "5*p+10", "5(p+2)", "5 (p + 2)", "5p+10", "5×(p+2)"]

    for source in passing {
      let rows = PatternFormula.test(source, formula: formula)
      XCTAssertEqual(rows.map(\.value), [25, 50], source)
      XCTAssertTrue(rows.allSatisfy(\.passes), source)
    }

    for source in ["5(x+2)", "5(p+3)", "5(p+2"] {
      XCTAssertFalse(
        PatternFormula.test(source, formula: formula).contains(where: \.passes), source)
    }

    let undefined = PatternFormula.test("5 / (p − 3)", formula: formula)
    XCTAssertEqual(undefined.map(\.value), [nil, 1])
    XCTAssertFalse(undefined[0].passes)
  }

  func testMoneyKeepsTheSignItsUnitWrites() {
    let amounts: [(Double, String, String, String)] = [
      (12.5, "zł", "pl", "12,50\u{00A0}zł"),
      (5000, "₺", "tr", "₺5.000"),
      (5000, "₩", "ko", "₩5,000"),
      (5000, "₺", "en", "₺5,000"),
      (12.5, "zł", "en", "zł\u{00A0}12.50"),
      (12.5, "$", "es_MX", "$12.50"),
      (-12.5, "$", "en", "\u{2212}$12.50"),
      (500, "¥", "fr", "500\u{00A0}¥"),
      (5, "US$", "pt", "US$\u{00A0}5"),
      (12.5, "PLN", "en", "PLN\u{00A0}12.50"),
      (5000, "₺ per kilo", "en", "₺5,000 per kilo"),
    ]

    for (value, unit, locale, text) in amounts {
      XCTAssertEqual(
        ActivityNumberFormat.format(value, unit: unit, locale: Locale(identifier: locale)), text)
    }

    XCTAssertTrue(ActivityNumberFormat.unitLeads("₺", locale: Locale(identifier: "tr")))
    XCTAssertFalse(ActivityNumberFormat.unitLeads("zł", locale: Locale(identifier: "pl")))
  }

  func testSnapsLikeMainsHandles() {
    XCTAssertEqual(ChartsMath.snap(0.30000000004, min: 0, max: 1, step: 0.1), 0.3)
    XCTAssertEqual(ChartsMath.snap(7.4, min: -5, max: 6, step: 1), 6)
    XCTAssertEqual(ChartsMath.snap(-3.6, min: -5, max: 6, step: 1), -4)
    XCTAssertTrue(ChartsMath.isMultiple(152.5, of: 2.5))
    XCTAssertFalse(ChartsMath.isMultiple(152.5, of: 5))
  }

  func testFormatsUnitsLikeMain() {
    let english = Locale(identifier: "en_US")
    let format = { (value: Double, unit: String?, signed: Bool, digits: Int?, grouping: Bool) in
      ActivityNumberFormat.format(
        value, unit: unit, signed: signed, digits: digits, grouping: grouping, locale: english)
    }

    XCTAssertEqual(format(24, "%", true, nil, true), "+24%")
    XCTAssertEqual(format(130.5, "m", false, nil, true), "130.5\u{00A0}m")
    XCTAssertEqual(format(-3, nil, false, nil, true), "\u{2212}3")
    XCTAssertEqual(format(1960, nil, false, nil, false), "1960")
    XCTAssertEqual(format(3869.68, "$", false, nil, true), "$3,870")
    XCTAssertEqual(format(3.5, "$", false, nil, true), "$3.50")
    XCTAssertEqual(format(3.001, "$", false, nil, true), "$3")
    XCTAssertEqual(format(7, "R$ por metro", false, nil, true), "R$7 por metro")
    XCTAssertEqual(format(0.000075, nil, false, nil, true), "0.000075")
    XCTAssertEqual(format(49.4567, "%", false, 1, true), "49.5%")
    XCTAssertEqual(ActivityNumberFormat.format(1_200_000, compact: true, locale: english), "1.2M")
    XCTAssertEqual(
      ActivityNumberFormat.format(1_200_000, digits: 1, compact: true, locale: english), "1.2M")
  }

  func testDrawingFollowsTheControlsAndDropsAnInvalidFrame() throws {
    let fields: FormulaModelFields = try decode(
      """
      {"outputs":[{"id":"height","label":"Height","formula":"3*x+1"}],
       "variables":[{"name":"x","label":"Input","min":0,"max":5,"step":1,"initial":2}],
       "shapes":{"alt":"The output bar grows.","items":[
         {"kind":"rectangle","x":"100","y":"20","width":"40","height":"3*x+1"},
         {"kind":"line","x":"0","y":"0","x2":"x*50","y2":"30","arrow":true,
          "when":{"name":"x","values":[5]}}]}}
      """)

    let shapes = try XCTUnwrap(fields.shapes)
    XCTAssertEqual(
      shapes.draw(fields.startingValues)?.map(\.shape), [.rectangle(width: 40, height: 7)])
    XCTAssertEqual(
      shapes.draw(["x": 5])?.map(\.shape),
      [
        .rectangle(width: 40, height: 16), .line(x2: 250, y2: 30, arrow: true),
      ])
    XCTAssertNil(shapes.draw(["x": 60]))
  }

  func testFormulaModelReadsOutputsLikeCore() throws {
    let fields: FormulaModelFields = try decode(
      """
      {"compareAt":5,"outputs":[{"formula":"1000 * (1 + rate / 100) ^ 20","id":"value","label":"Value","unit":"$"}],
       "variables":[{"initial":5,"label":"Rate","max":12,"min":0,"name":"rate","step":0.5,"unit":"%"}]}
      """)

    XCTAssertEqual(
      fields.value(output: nil, inputs: ["rate": 7])!, 3869.6844624861833, accuracy: 1e-9)
    XCTAssertNil(fields.value(output: nil, inputs: ["rate": 13]), "Out of the slider's range")
    XCTAssertNil(fields.value(output: nil, inputs: ["other": 1]), "Not a slider")

    let scenario: FormulaModelFields = try decode(
      """
      {"events":[{"label":"Rent goes up $500","name":"rentUp"}],
       "outputs":[{"formula":"price * 1000 - 2000 - rentUp * 500","id":"profit","label":"Profit"}],
       "variables":[{"initial":3,"label":"Price","max":6,"min":2,"name":"price","step":0.5}]}
      """)

    XCTAssertEqual(scenario.value(output: "profit", inputs: [:]), 1000)
    XCTAssertEqual(scenario.value(output: "profit", inputs: ["rentUp": 1, "price": 4]), 1500)

    let view = FormulaModelView(
      fields: scenario, axis: scenario.variables[0], charted: scenario.outputs[0],
      sliders: ["price": 3], events: ["rentUp": 1])
    XCTAssertEqual(view.delta, .init(amount: -500, digits: 1))
    XCTAssertEqual(view.baseline?.kind, .whatIf)
  }

  /// A model made again before Check (a fold, a rotation) that opened at the check's inputs would
  /// read out the expected answer.
  func testAFormulaModelOpensAtTheCheckInputsOnlyOnceChecked() throws {
    let fields: FormulaModelFields = try decode(
      """
      {"outputs":[{"formula":"100 * (1 + rate / 100) * (1 - rate / 100)","id":"price","label":"Final price","unit":"R$"}],
       "variables":[{"initial":10,"label":"Up, then down","max":50,"min":0,"name":"rate","step":1,"unit":"%"}]}
      """)
    let check: ActivityCheck = try decode(
      """
      {"kind":"numeric","question":"A R$100 price goes up 20% and then down 20%. Where does it end?",
       "answer":96,"tolerance":{"kind":"absolute","value":0.5},"unit":"R$","explanation":"",
       "inputs":[{"name":"rate","value":20}],"output":"price"}
      """)

    let answering = fields.opening(check: check, phase: .answering)
    XCTAssertEqual(answering.sliders, ["rate": 10])
    XCTAssertEqual(
      try XCTUnwrap(fields.value(output: "price", inputs: answering.sliders)), 99, accuracy: 1e-9)

    let checked = fields.opening(check: check, phase: .checked(isCorrect: false))
    XCTAssertEqual(checked.sliders, ["rate": 20], "The expected point sits on the curve")
  }

  func testAPracticeTargetIsTheNearestStopTheCheckAccepts() throws {
    func target(
      _ formula: String, min: Double, max: Double, step: Double, learner: Double, answer: Double,
      places: Int, verdict: Bool? = false
    ) throws -> (x: Double, y: Double)? {
      let fields: FormulaModelFields = try decode(
        """
        {"outputs":[{"formula":"\(formula)","id":"y","label":"Y"}],
         "variables":[{"initial":\(min),"label":"X","max":\(max),"min":\(min),"name":"R","step":\(step)}]}
        """)
      let view = FormulaModelView(
        fields: fields, axis: fields.variables[0], charted: fields.outputs[0],
        sliders: ["R": learner], events: [:])
      return view.practiceTarget(verdict: verdict) {
        LessonGrading.acceptsReading(
          $0, expected: answer, tolerance: .init(kind: .absolute, value: 0),
          places: places)
      }
    }

    let ohm = try XCTUnwrap(
      target("6 / R", min: 6, max: 30, step: 2, learner: 22, answer: 0.5, places: 1))
    XCTAssertEqual(ohm.x, 12)
    XCTAssertEqual(ohm.y, 0.5, accuracy: 1e-9)
    XCTAssertEqual(
      try target("6 / R", min: 6, max: 30, step: 2, learner: 24, answer: 0.5, places: 1)?.x, 12)

    XCTAssertEqual(
      try target("R * (7.5 - R)", min: 0, max: 7, step: 1, learner: 6, answer: 11, places: 2)?.x,
      2, "Neither 5 nor 6 reads 11, though the curve crosses it between them")
    XCTAssertEqual(
      try target("R * (12 - R)", min: 0, max: 10, step: 1, learner: 5, answer: 36, places: 2)?.x,
      6, "The curve's top is a stop")
    XCTAssertEqual(
      try target("(R - 5) ^ 2", min: 0, max: 10, step: 1, learner: 5, answer: 1, places: 2)?.x,
      4, "The lower of two stops as near")

    XCTAssertNil(
      try target("6 / R", min: 6, max: 30, step: 2, learner: 22, answer: 0.55, places: 2),
      "No stop reads 0.55")
    XCTAssertNil(
      try target(
        "6 / R", min: 6, max: 30, step: 2, learner: 12, answer: 0.5, places: 1, verdict: true),
      "A right answer draws no target")
    XCTAssertNil(
      try target(
        "6 / R", min: 6, max: 30, step: 2, learner: 30, answer: 0.5, places: 1, verdict: nil),
      "A revealed solution has no verdict, so no target")
  }

  func testPatternTesterTestsRegexesAndFormulasLikeCore() throws {
    XCTAssertFalse(PatternRegex.isSafe("(a+)+"))
    XCTAssertFalse(PatternRegex.isSafe("(a|aa)*"))
    XCTAssertFalse(PatternRegex.isSafe("(\\w)\\1"))
    XCTAssertTrue(PatternRegex.isSafe("^\\d{5}(-\\d{4})?$"))
    XCTAssertTrue(PatternRegex.isSafe("[(]+"))
    XCTAssertTrue(PatternRegex.isSafe("(ab)?c+"))

    let zip: PatternTesterFields = try decode(
      """
      {"hints":[],"mode":"regex","shouldMatch":["94103","94103-1234"],
       "shouldNotMatch":["9410","941031","94103-12"],"solution":"^\\\\d{5}(-\\\\d{4})?$","task":"ZIP"}
      """)

    guard case .regex = zip else {
      return XCTFail("A regex tester")
    }

    let price: PatternTesterFields = try decode(
      """
      {"examples":[{"inputs":[{"name":"A1","value":100},{"name":"B1","value":0.2}],"output":120},
                   {"inputs":[{"name":"A1","value":50},{"name":"B1","value":0.1}],"output":55}],
       "hints":[],"mode":"formula","solution":"A1*(1+B1)","task":"Price",
       "tolerance":{"kind":"absolute","value":0.01}}
      """)

    guard case .formula(let formula) = price else {
      return XCTFail("A formula tester")
    }

    let rows = PatternFormula.test("=a1*(1+b1)", formula: formula)
    XCTAssertEqual(rows[0].value ?? .nan, 120, accuracy: 1e-10)
    XCTAssertTrue(rows.allSatisfy(\.passes))
    XCTAssertFalse(PatternFormula.test("A1*B1", formula: formula).allSatisfy(\.passes))
    XCTAssertEqual(PatternFormula.test("=LOG(A1)", formula: formula)[0].value, 2)
    XCTAssertEqual(PatternFormula.test("=log(A1,10)", formula: formula)[0].value, 2)

    for source in ["A1(1+B1)", "A1×(1+B1)", "A1·B1", "A1⋅B1", "A1÷B1", "A1−B1", "π", "A1²", "A1B1"]
    {
      XCTAssertEqual(
        PatternFormula.test(source, formula: formula).map(\.value), [nil, nil], source)
    }
  }

  private func decode<Value: Decodable>(_ json: String) throws -> Value {
    try JSONDecoder().decode(Value.self, from: Data(json.utf8))
  }
}
