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

  func testGuessMoneyRetainsItsCurrencyWhileWordCountsStayBare() {
    XCTAssertEqual(ActivityNumberFormat.currencyUnit("R$"), "R$")
    XCTAssertNil(ActivityNumberFormat.currencyUnit("days"))
    XCTAssertEqual(
      ActivityNumberFormat.guess(1200, unit: "R$", locale: Locale(identifier: "pt_BR")),
      "R$\u{00A0}1.200")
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

  /// Postgres stores the fields shorter keys first, but main hashes them after core's schema parse,
  /// which writes keys alphabetically, as the app encodes them.
  func testSeedsARealSimulationLikeMain() throws {
    let stored = try JSONDecoder().decode(
      JSONValue.self,
      from: Data(
        #"""
        {"mode": "chance", "runs": 200, "model": {"hit": {"value": 1, "comparison": "exactly"},
         "kind": "binomial", "trials": 1, "probability": 0.1}, "hitLabel": "Cartão premiado",
         "trialLabel": "Retirada"}
        """#.utf8))
    let json = ChartsRandom.json(stored)

    XCTAssertEqual(
      json,
      #"{"hitLabel":"Cartão premiado","mode":"chance","model":{"hit":{"comparison":"exactly","value":1},"kind":"binomial","probability":0.1,"trials":1},"runs":200,"trialLabel":"Retirada"}"#
    )
    XCTAssertEqual(SeededShuffle.hashSeed(json), 1_483_884_420)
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

  func testChanceRunsAreSeededLikeMain() {
    let binomial = RandomSimulationFields.Model.binomial(
      trials: 10, probability: 0.5, hit: .init(comparison: .exactly, value: 5))
    XCTAssertEqual(ChanceModel.run(binomial, runs: 5, seed: 123), [4, 8, 5, 7, 2])
    XCTAssertEqual(ChanceModel.exactChance(binomial), 0.24609375, accuracy: 1e-12)

    let dice = RandomSimulationFields.Model.diceSum(
      count: 2, sides: 6, hit: .init(comparison: .atLeast, value: 10))
    XCTAssertEqual(ChanceModel.run(dice, runs: 5, seed: 9), [7, 7, 11, 7, 7])
    XCTAssertEqual(ChanceModel.exactChance(dice), 6.0 / 36, accuracy: 1e-12)

    XCTAssertEqual(
      ChanceModel.exactChance(.sharedBirthday(people: 23, days: 365)), 0.5072972343239854,
      accuracy: 1e-12)
  }

  func testSamplingRunsAreSeededLikeMain() {
    let poll = SamplingModel.simulate(.proportion(0.5), runs: 200, seed: 11, size: 400)
    XCTAssertEqual(Array(poll.prefix(3)), [0.47, 0.475, 0.5])
    XCTAssertEqual(SamplingModel.middleRange(poll), 0.45...0.545)

    let heights = SamplingModel.simulate(.mean(170, sd: 10), runs: 3, seed: 5, size: 25)
    XCTAssertEqual(heights[0], 169.96721907913445, accuracy: 1e-9)
    XCTAssertEqual(heights[2], 172.3476576542692, accuracy: 1e-9)

    XCTAssertEqual(
      SamplingModel.simulate(.proportion(0.3), runs: 3, seed: 5, size: 5000),
      [0.2998, 0.2948, 0.3076])
    XCTAssertEqual(SamplingModel.digits(margin: 0.049, population: .proportion(0.5)), 0)
    XCTAssertEqual(SamplingModel.digits(margin: 0.005, population: .proportion(0.5)), 1)
  }

  func testLineCrossingHandleFitsMeasuredPlotIncludingFlatLines() throws {
    let fields: LineCrossingFields = try decode(
      """
      {"change":"","feedback":{"wrongDirection":"","wrongLine":""},
       "lines":[{"id":"cost","intercept":50,"label":"Cost","slope":0},
                {"id":"revenue","intercept":0,"label":"Revenue","slope":7}],
       "shift":{"amount":20,"direction":"up","line":"cost"},"xLabel":"Cups","yLabel":"Dollars"}
      """)
    let domain = LineCrossingModel.domain(fields)
    for plot in [LineCrossingModel.Point(x: 128, y: 130), .init(x: 300, y: 172)] {
      let slides = LineCrossingModel.slides(fields, plot: plot)
      XCTAssertEqual(slides.count, 2)
      for slide in slides {
        XCTAssertTrue(slide.offsets.contains(0))
        for offset in slide.offsets {
          let point = slide.at(offset)
          let x = (point.x - domain.min.x) / domain.size.x * plot.x
          let y = (point.y - domain.min.y) / domain.size.y * plot.y
          XCTAssertGreaterThanOrEqual(min(x, plot.x - x, y, plot.y - y), 16 - 1e-9)
        }
      }
    }
  }

  /// The handles rest where main's `chartSlides` puts them, so a learner on the web and on an
  /// iPhone grabs the same spot on each line. Main's numbers for the same lines and plot.
  func testLineCrossingHandlesRestWhereMainPutsThem() throws {
    let eggs: LineCrossingFields = try decode(
      """
      {"change":"","feedback":{"wrongDirection":"","wrongLine":""},
       "lines":[{"id":"supply","intercept":1,"label":"Supply","slope":0.5},
                {"id":"demand","intercept":10,"label":"Demand","slope":-1}],
       "shift":{"amount":2,"direction":"left","line":"supply"},"xLabel":"Eggs","yLabel":"Price"}
      """)
    let breakEven: LineCrossingFields = try decode(
      """
      {"change":"","feedback":{"wrongDirection":"","wrongLine":""},
       "lines":[{"id":"cost","intercept":50,"label":"Cost","slope":2},
                {"id":"revenue","intercept":0,"label":"Revenue","slope":7}],
       "shift":{"amount":20,"direction":"up","line":"cost"},"xLabel":"Cups","yLabel":"Dollars"}
      """)

    for (fields, plot, rests, real) in [
      (
        eggs, LineCrossingModel.Point(x: 300, y: 200),
        [(10.255555555555555, 6.127777777777777), (3.5, 6.5)],
        (8.255555555555555, 6.127777777777777)
      ),
      (
        breakEven, .init(x: 260, y: 192),
        [(21.115384615384617, 92.23076923076923), (2.25, 15.75)],
        (21.115384615384617, 112.23076923076923)
      ),
    ] {
      let slides = LineCrossingModel.slides(fields, plot: plot)
      XCTAssertEqual(slides.count, 2)
      let first = try XCTUnwrap(slides.first)
      XCTAssertEqual(first.offsets.count, 17)

      for (slide, rest) in zip(slides, rests) {
        XCTAssertEqual(slide.at(0).x, rest.0, accuracy: 1e-9)
        XCTAssertEqual(slide.at(0).y, rest.1, accuracy: 1e-9)
      }

      XCTAssertEqual(first.at(fields.realOffset).x, real.0, accuracy: 1e-9)
      XCTAssertEqual(first.at(fields.realOffset).y, real.1, accuracy: 1e-9)
    }
  }

  func testLineCrossingMovesGradesAndPutsASavedMoveBack() throws {
    let fields: LineCrossingFields = try decode(
      """
      {"change":"Bird flu cut the number of laying hens.",
       "feedback":{"wrongDirection":"Fewer hens.","wrongLine":"Not demand."},
       "lines":[{"id":"supply","intercept":1,"label":"Supply","slope":0.5},
                {"id":"demand","intercept":10,"label":"Demand","slope":-1}],
       "shift":{"amount":2,"direction":"left","line":"supply"},"xLabel":"Eggs sold","yLabel":"Price"}
      """)

    let supply = LineCrossingModel.line(fields.lines[0])
    let demand = LineCrossingModel.line(fields.lines[1])
    XCTAssertEqual(LineCrossingModel.crossing(supply, demand), .init(x: 6, y: 4))

    // Left moves each price to 2 fewer eggs: y = 1 + 0.5 (x + 2).
    let moved = LineCrossingModel.moved(supply, by: -2, axis: .horizontal)
    XCTAssertEqual(moved.intercept, 2)
    XCTAssertEqual(LineCrossingModel.crossing(moved, demand).x, 16.0 / 3, accuracy: 1e-12)

    let right = try ActivityAnswer(encoding: LineShiftAnswer(curve: "supply", direction: .left))
    let wrongWay = try ActivityAnswer(encoding: LineShiftAnswer(curve: "supply", direction: .right))
    let wrongLine = try ActivityAnswer(encoding: LineShiftAnswer(curve: "demand", direction: .left))
    XCTAssertTrue(LineCrossingModel.grade(fields, right))
    XCTAssertFalse(LineCrossingModel.grade(fields, wrongWay))
    XCTAssertFalse(LineCrossingModel.grade(fields, wrongLine))

    XCTAssertEqual(LineCrossingModel.restoredOffsets(fields, answer: right), ["supply": -2])
    XCTAssertEqual(LineCrossingModel.restoredOffsets(fields, answer: wrongWay), ["supply": 2])
    XCTAssertEqual(LineCrossingModel.restoredOffsets(fields, answer: .numeric(4)), [:])
    XCTAssertEqual(
      LineCrossingModel.restoredOffsets(fields, answer: .numeric(14.0 / 3)), ["supply": -2])
    XCTAssertEqual(
      LineCrossingModel.restoredOffsets(fields, answer: .numeric(16.0 / 3), readsX: true),
      ["supply": -2])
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
          $0, expected: answer, tolerance: .init(kind: .absolute, value: 0), minTolerance: nil,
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

  func testBalanceMovesLikeMain() throws {
    let start = try XCTUnwrap(BalanceModel.parse(left: "4*x + 1", right: "2*x + 7", variable: "x"))
    XCTAssertEqual(start.left, .init(units: 1, x: 4))
    XCTAssertEqual(BalanceModel.solve(start), 3)
    XCTAssertTrue(BalanceModel.canDrawBlocks(start, solution: 3))
    XCTAssertEqual(BalanceModel.tilt(start, solution: 3), 0)

    let oneSided = BalanceModel.apply(.takeX(.left), to: start)
    XCTAssertGreaterThan(BalanceModel.tilt(oneSided, solution: 3), 0, "The right pan is heavier")

    var state = start
    for move in [BalanceModel.Move.takeX(.left), .takeX(.right), .takeX(.left), .takeX(.right)] {
      state = BalanceModel.apply(move, to: state)
    }
    state = BalanceModel.apply(.takeUnit(.left), to: state)
    state = BalanceModel.apply(.takeUnit(.right), to: state)
    XCTAssertEqual(BalanceModel.splitGroups(state), 2)
    state = BalanceModel.apply(.split(2), to: state)
    XCTAssertEqual(BalanceModel.isolatedValue(state), 3)

    let steps = [
      BalanceModel.parse(left: "2*x + 1", right: "7", variable: "x"),
      BalanceModel.parse(left: "2*x", right: "6", variable: "x"),
      BalanceModel.parse(left: "x", right: "3", variable: "x"),
    ]
    XCTAssertEqual(
      BalanceModel.reachedSteps(current: state, history: [], solution: 3, steps: steps), 3)
    XCTAssertEqual(
      BalanceModel.reachedSteps(current: start, history: [], solution: 3, steps: steps), 0)

    let symbolic = try XCTUnwrap(BalanceModel.parse(left: "2*x - 3", right: "7", variable: "x"))
    XCTAssertFalse(
      BalanceModel.canDrawBlocks(symbolic, solution: 5), "Negative blocks are solved in symbols")
    XCTAssertEqual(BalanceModel.text(.init(units: 1, x: 2), symbol: "x") { "\(Int($0))" }, "2x + 1")
    XCTAssertEqual(BalanceModel.text(.init(units: 0, x: 1), symbol: "x") { "\(Int($0))" }, "x")
    XCTAssertEqual(
      BalanceModel.text(.init(units: -3, x: 2), symbol: "x") { "\(Int($0))" }, "2x − 3")
    XCTAssertEqual(
      BalanceModel.text(.init(units: 5, x: -1), symbol: "x") { "\(Int($0))" }, "−x + 5")
    XCTAssertEqual(
      BalanceModel.moveChoices(next: "B", wrongMoves: ["A", "B", "C"], index: 1), ["A", "C", "B"])
  }

  func testGeometryBoardReadsAndMovesLikeMain() throws {
    let fields: GeometryBoardFields = try decode(
      """
      {"invariant":"180°.","measure":"angleSum","points":[{"id":"a","movable":true,"x":0,"y":0},
       {"id":"b","movable":false,"x":4,"y":0},{"id":"c","movable":true,"x":1,"y":3}]}
      """)

    let reading = GeometryBoardModel.read(fields.points, measure: .angleSum)
    XCTAssertEqual(reading.parts.reduce(0, +), 180)
    XCTAssertEqual(reading.total, 180)
    XCTAssertEqual(GeometryBoardModel.roundParts([33.4, 33.3, 33.3], digits: 0), [34, 33, 33])

    let step = GeometryBoardModel.gridStep(fields.points)
    XCTAssertEqual(step, 1)
    let bounds = GeometryBoardModel.bounds(fields.points, measure: .angleSum, step: step)
    let minArea = GeometryBoardModel.area(fields.points) * 0.05
    let moved = GeometryBoardModel.move(
      fields.points, index: 2, to: (2.2, 4.4), bounds: bounds, measure: .angleSum, minArea: minArea,
      step: step)
    XCTAssertEqual(moved?[2].x, 2)
    XCTAssertEqual(moved?[2].y, 4)
    XCTAssertNil(
      GeometryBoardModel.move(
        fields.points, index: 1, to: (5, 0), bounds: bounds, measure: .angleSum, minArea: minArea,
        step: step), "A fixed corner never moves")
    XCTAssertNil(
      GeometryBoardModel.move(
        fields.points, index: 2, to: (2, 0), bounds: bounds, measure: .angleSum, minArea: minArea,
        step: step), "A flattened shape is refused")

    let right: GeometryBoardFields = try decode(
      """
      {"invariant":"a² + b² = c²","measure":"pythagoras","points":[{"id":"a","movable":false,"x":0,"y":0},
       {"id":"b","movable":true,"track":"horizontal","x":3,"y":0},{"id":"c","movable":true,"track":"vertical","x":0,"y":4}]}
      """)
    let squares = GeometryBoardModel.read(right.points, measure: .pythagoras)
    XCTAssertEqual(squares.parts.sorted(), [9, 16])
    XCTAssertEqual(squares.total, 25)
  }

  func testMoleculeBuildsLikeCore() throws {
    let target = try XCTUnwrap(MoleculeModel.parse("CO2"))
    XCTAssertEqual(target.map(\.element), ["C", "O"])
    XCTAssertEqual(target.map(\.count), [1, 2])
    XCTAssertNil(MoleculeModel.parse("C2x"))
    XCTAssertEqual(MoleculeModel.formulaText(target), "CO₂")

    // The browser test builds carbon dioxide from a selected carbon.
    let (withCarbon, carbon) = MoleculeModel.add("C", to: .empty, bondTo: nil)
    let (withOne, firstOxygen) = MoleculeModel.add("O", to: withCarbon, bondTo: carbon)
    let (withTwo, secondOxygen) = MoleculeModel.add("O", to: withOne, bondTo: carbon)
    var build = withTwo
    XCTAssertEqual([carbon, firstOxygen, secondOxygen], ["c1", "o1", "o2"])
    XCTAssertFalse(MoleculeModel.isComplete(build, target), "Single bonds leave bonds open")
    XCTAssertEqual(
      build.atoms.filter {
        MoleculeModel.bondsUsed(build, $0.id) < MoleculeModel.valence(of: $0.element)
      }.count, 3)

    build = MoleculeModel.stepBond(build, carbon, firstOxygen)
    build = MoleculeModel.stepBond(build, carbon, secondOxygen)
    XCTAssertTrue(MoleculeModel.isComplete(build, target))

    for _ in 0..<3 {
      build = MoleculeModel.stepBond(build, carbon, firstOxygen)
    }
    XCTAssertEqual(
      MoleculeModel.bondOrder(build, carbon, firstOxygen), 1, "Triple wraps to none, then single")

    let removed = MoleculeModel.remove("o1", from: build)
    XCTAssertEqual(MoleculeModel.add("O", to: removed, bondTo: nil).1, "o1", "A free id is reused")

    let ethanol = try XCTUnwrap(
      MoleculeModel.findStructure(XCTUnwrap(MoleculeModel.parse("C2H6O"))))
    XCTAssertTrue(MoleculeModel.isComplete(ethanol, try XCTUnwrap(MoleculeModel.parse("C2H6O"))))
    let dioxide = try XCTUnwrap(MoleculeModel.findStructure(target))
    XCTAssertEqual(dioxide.bondTotal, 4)
    XCTAssertEqual(Set(dioxide.bonds.map(\.order)), [2])
  }

  private func decode<Value: Decodable>(_ json: String) throws -> Value {
    try JSONDecoder().decode(Value.self, from: Data(json.utf8))
  }
}
