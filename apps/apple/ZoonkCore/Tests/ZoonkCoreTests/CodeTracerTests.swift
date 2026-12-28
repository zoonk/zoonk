import Foundation
import Testing

@testable import ZoonkCore

struct CodeTracerTests {
  @Test func asksEachPauseOnTheNextStepInTurnThenLetsTheCodeGoOn() throws {
    let fields = try JSONDecoder().decode(
      CodeTracerFields.self,
      from: Data(
        #"""
        {"code":"let x = 1;","language":"javascript","pauses":[{"options":[],"question":"x?","step":3,"variable":"x"},{"options":[],"question":"y?","step":3,"variable":"y"}],"trace":[],"watch":[]}
        """#.utf8))

    #expect(fields.blockingPause(after: 2, predictions: [:]) == 0)
    #expect(fields.blockingPause(after: 2, predictions: ["0": "b"]) == 1)
    #expect(fields.blockingPause(after: 2, predictions: ["0": "b", "1": "c"]) == nil)
  }

  /// Core writes the traced value as JavaScript does, so the option that states it is found.
  @Test func findsTheOptionThatStatesAVerySmallValue() throws {
    let fields = try JSONDecoder().decode(
      CodeTracerFields.self,
      from: Data(
        #"""
        {"code":"tol = 0.00001","language":"python","pauses":[{"options":[{"id":"a","text":"0.0001"},{"id":"b","text":"0.00001"}],"question":"tol?","step":0,"variable":"tol"}],"trace":[{"line":1,"values":[{"name":"tol","value":0.00001}]}],"watch":["tol"]}
        """#.utf8))

    #expect(fields.expectedPairs == ["0": "b"])
  }

  /// Each expected text is what Node's `String(value)` prints.
  @Test(arguments: [
    (0.0, "0"), (-0.0, "0"), (7, "7"), (-3, "-3"), (2.5, "2.5"), (100, "100"),
    (0.1 + 0.2, "0.30000000000000004"), (0.00001, "0.00001"), (0.000001, "0.000001"),
    (-0.0000015, "-0.0000015"), (1e-7, "1e-7"), (1.25e-9, "1.25e-9"),
    (1e20, "100000000000000000000"),
    (1e21, "1e+21"), (1.5e300, "1.5e+300"), (1_152_921_504_606_846_976, "1152921504606847000"),
    (12345.678, "12345.678"),
  ])
  func writesANumberAsJavaScriptDoes(value: Double, text: String) {
    #expect(JavaScriptNumber.text(value) == text)
  }
}
