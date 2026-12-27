/// Numbers as core writes them in a grid's cells and a code trace.
public enum JavaScriptNumber {
  /// JavaScript's `String(value)`: "7", "2.5", "0.00001", and an exponent below 1e-6 or from 1e21.
  public static func text(_ value: Double) -> String {
    guard value.isFinite else {
      return value.isNaN ? "NaN" : value > 0 ? "Infinity" : "-Infinity"
    }

    guard value != 0 else { return "0" }

    // Swift picks the same shortest digits and only sets them its own way: "1e-05", "12.0".
    let parts = "\(abs(value))".split(separator: "e")
    let decimal = parts[0].split(separator: ".")
    let written = decimal.joined()
    let significant = written.drop { $0 == "0" }
    let trailing = significant.reversed().prefix { $0 == "0" }.count
    let digits = String(significant.dropLast(trailing))
    /// Where the decimal point sits, counted from the first digit.
    let point =
      decimal[0].count - (written.count - significant.count)
      + (parts.count > 1 ? Int(parts[1]) ?? 0 : 0)

    return (value < 0 ? "-" : "") + set(digits, point: point)
  }

  private static func set(_ digits: String, point: Int) -> String {
    let zeros = { (count: Int) in String(repeating: "0", count: count) }

    switch point {
    case digits.count...max(21, digits.count) where point <= 21:
      return digits + zeros(point - digits.count)
    case 1..<max(digits.count, 1):
      return digits.prefix(point) + "." + digits.dropFirst(point)
    case -5...0:
      return "0." + zeros(-point) + digits
    default:
      let mantissa = digits.count > 1 ? digits.prefix(1) + "." + digits.dropFirst() : digits[...]
      return "\(mantissa)e\(point > 0 ? "+" : "-")\(abs(point - 1))"
    }
  }
}
