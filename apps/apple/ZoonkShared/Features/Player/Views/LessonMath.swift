import SwiftUI
import UIKit

/// Main draws LaTeX with KaTeX; this sets it as text, as Android's `typesetMath` does, so it wraps
/// and scales with Dynamic Type. VoiceOver says it in the words the web and Android say: "x
/// squared", "1 over 4".
enum LessonMath {
  static func typeset(_ latex: String) -> RichInline {
    // A raised ring is a degree sign (`90^\circ`); on the line it composes functions (`f \circ g`).
    let source = repaired(latex).replacing(/(\^\s*\{?\s*)\\circ(?![A-Za-z])/) {
      "\($0.output.1)\\degree"
    }
    var parser = Parser(source: Array(source))
    var piece = parser.parse(until: nil, style: .normal)

    // The font has no composition ring, and the system's is as faint as a dot. Its degree sign is the
    // same ring in the letters' weight, so that stands on the line instead.
    while let ring = piece.text.range(of: "∘") {
      let style = piece.text[ring][Style.self] ?? .normal
      let lowered = Style(offset: style.offset - 0.33 * style.size, size: style.size)
      piece.text[ring][Style.self] = lowered
      piece.text[ring][AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] =
        lowered.baselineOffset
      piece.text.characters.replaceSubrange(ring, with: "°")
    }

    // Keep short terms together between natural breaks in prose or before ±, even in a compound formula.
    let terms = piece.text.characters.split(separator: " ")
    if terms.allSatisfy({ $0.count <= 20 }) {
      while let gap = piece.text.range(of: "\u{2005}", options: .literal) {
        piece.text.characters.replaceSubrange(gap, with: "\u{00A0}")
      }
    }

    return RichInline(
      text: piece.text,
      spoken: piece.spoken.split(whereSeparator: \.isWhitespace).joined(separator: " "))
  }

  /// Structured AI output can over-escape a command (`\\rightarrow`); main accepts it, so this does
  /// too. Over-escaping doubles `\begin` as well, so beside a plain `\begin` it's a row break.
  private static func repaired(_ latex: String) -> String {
    guard !latex.replacing(#"\\begin"#, with: "").contains(/\\begin\s*\{/) else { return latex }

    return latex.replacing(/(\\\\){2}|\\\\[A-Za-z]+/) {
      $0.output.0.dropFirst($0.output.0.last == "\\" ? 2 : 1)
    }
  }

  struct Style: Equatable, Hashable, AttributedStringKey {
    static let name = "math-script"
    typealias Value = Style
    var offset: CGFloat = 0
    var size: CGFloat = 1

    static let normal = Style()

    func child(raised: Bool, label: Bool = false) -> Style {
      let distance = label ? (raised ? 0.94 : -0.82) : (raised ? 0.37 : -0.19)
      return Style(offset: offset + distance * size, size: max(0.62, size * 0.75))
    }

    var baselineOffset: CGFloat {
      UIFontMetrics(forTextStyle: .body).scaledValue(for: TypeStyle.body.size * offset)
    }
  }

  fileprivate enum Word: AttributedStringKey {
    typealias Value = Bool
    static let name = "math-word"
  }

  fileprivate struct Piece {
    var text = AttributedString()
    var spoken = ""

    var plain: String { String(text.characters) }

    func marked(_ kind: FormulaMark.Kind) -> Piece {
      guard let first = text.characters.indices.first else { return self }
      var result = self
      let range = first..<text.characters.index(after: first)
      let mark = FormulaMark(kind: kind, length: plain.utf16.count)
      result.text[range][FormulaMark.self] = (text[range][FormulaMark.self] ?? []) + [mark]
      return result
    }

    func stack(_ label: Piece) -> Piece {
      guard !plain.isEmpty, !label.plain.isEmpty else { return self + label }
      return (self + label).marked(.stack(plain.utf16.count))
    }

    func endsInScript(_ style: Style) -> Bool {
      guard let last = text.runs.last else { return false }
      return (last[AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] ?? 0)
        != style.baselineOffset
    }

    var short: Bool {
      plain.count <= 4 && !plain.contains(where: { "\u{2005}√/⁄".contains($0) })
        && !text.runs.contains {
          $0[AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] != nil
        }
    }

    func single(_ style: Style) -> Bool {
      let base = text.runs.filter {
        ($0[AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] ?? 0)
          == style.baselineOffset
      }.map { String(text[$0.range].characters) }.joined().filter { !$0.isWhitespace }
      return base.count <= 1 || base.allSatisfy { $0.isNumber || ".,".contains($0) }
        || (text[Word.self] == true && !plain.contains(where: \.isWhitespace))
    }

    var said: String {
      spoken.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func + (lhs: Piece, rhs: Piece) -> Piece {
      Piece(text: lhs.text + rhs.text, spoken: lhs.spoken + rhs.spoken)
    }

    static func += (lhs: inout Piece, rhs: Piece) {
      lhs = lhs + rhs
    }
  }

  /// Marks that change what a letter means: a mean (x̄), a vector (v⃗), a rate of change (ẋ).
  fileprivate enum Accent: String {
    case bar, overline, vec, overrightarrow, hat, widehat, dot, tilde

    /// A combining mark after each character, so it sits over it.
    var mark: Character {
      switch self {
      case .bar: "\u{0304}"
      case .overline: "\u{0305}"
      case .vec, .overrightarrow: "\u{20D7}"
      case .hat, .widehat: "\u{0302}"
      case .dot: "\u{0307}"
      case .tilde: "\u{0303}"
      }
    }

    func spoken(_ base: String) -> String {
      switch self {
      case .bar, .overline: Words.bar(base)
      case .vec, .overrightarrow: Words.vector(base)
      case .hat, .widehat: Words.hat(base)
      case .dot: Words.dot(base)
      case .tilde: Words.tilde(base)
      }
    }
  }

  fileprivate struct Parser {
    let source: [Character]
    var index = 0
    /// The matrices and systems being read, innermost last.
    private var environments: [String] = []

    init(source: [Character]) {
      self.source = source
    }

    mutating func parse(until end: Character?, style: Style) -> Piece {
      var result = Piece()

      while index < source.count {
        let character = source[index]

        if character == end {
          index += 1
          return result
        }

        if character == "\\" {
          result += spaced(command(style: style), after: result, style: style)
          continue
        }

        index += 1

        switch character {
        case "{":
          let group = parse(until: "}", style: style)
          result +=
            followedByScript && (!group.single(style) || group.endsInScript(style))
            ? scriptBase(group, style: style) : group
        case "^", "_":
          if let symbol = result.text.characters.last, Self.limitOperators.contains(symbol) {
            index -= 1
            result += limits(style: style)
          } else {
            result += script(raised: character == "^", style: style)
          }
        case "~":
          result += run(" ", style: style, italic: false)
        case "&":
          let isAligned = environments.last?.contains("align") ?? true
          result += Piece(
            text: isAligned
              ? AttributedString() : run("\u{00A0}\u{00A0}", style: style, italic: false).text,
            spoken: " ")
        case _ where Self.spaces.contains(character):
          break
        default:
          result += spaced(symbol(character, style: style), after: result, style: style)
        }
      }

      return result
    }

    /// A relation or operator, set apart by a space as KaTeX spaces `=` and `+` (not in an exponent
    /// or index). A sign that starts an expression or follows an operator, a bracket or a comma
    /// stays with its number: `−3`.
    private func spaced(_ piece: Piece, after result: Piece, style: Style) -> Piece {
      let text = String(piece.text.characters)
      let isBinary = Self.binaryOperators.contains(text)

      let canWrapBefore = text == "±" || text == "∓"
      guard style == .normal || canWrapBefore, isBinary || Self.relations.contains(text) else {
        return piece
      }

      if isBinary, result.text.characters.last.map({ "\u{00A0}\n([{,".contains($0) }) ?? true {
        return piece
      }

      let gap = Piece(text: run("\u{00A0}", style: style, italic: false).text, spoken: " ")
      let space = canWrapBefore ? " " : "\u{2005}"
      let before = Piece(text: run(space, style: style, italic: false).text, spoken: " ")
      return before + piece + gap
    }

    private var followedByScript: Bool {
      source[index...].first(where: { !Self.spaces.contains($0) }).map { "^_".contains($0) }
        ?? false
    }

    private func bracketed(_ piece: Piece, style: Style) -> Piece {
      run("(", style: style, italic: false) + piece + run(")", style: style, italic: false)
    }

    private func scriptBase(_ piece: Piece, style: Style) -> Piece {
      Piece(text: bracketed(piece, style: style).text, spoken: "\(piece.said), ")
    }

    private mutating func script(raised: Bool, style: Style) -> Piece {
      let piece = argument(style: style.child(raised: raised))
      let said = piece.said

      let spoken =
        if said.isEmpty || Self.attachedMarks.contains(said) {
          said
        } else if !raised {
          " \(Words.sub(said)) "
        } else if said == "2" {
          " \(Words.squared) "
        } else if said == "3" {
          " \(Words.cubed) "
        } else {
          " \(Words.power(said)) "
        }

      return Piece(text: piece.text, spoken: spoken)
    }

    /// Where a sum or an integral starts and ends, said as limits and never as an index and a power.
    private mutating func limits(style: Style) -> Piece {
      var result = Piece()
      var lower = ""
      var upper = ""
      skipSpaces()

      while index < source.count, "^_".contains(source[index]) {
        let raised = source[index] == "^"
        index += 1
        let piece = argument(style: style.child(raised: raised))
        result += piece
        if raised { upper = piece.said } else { lower = piece.said }
        skipSpaces()
      }

      result.spoken =
        switch (lower.isEmpty, upper.isEmpty) {
        case (false, false): " \(Words.fromTo(lower, upper)) "
        case (false, true): " \(Words.over(lower)) "
        case (true, false): " \(Words.upTo(upper)) "
        case (true, true): ""
        }
      return result
    }

    /// The end of a row, with its optional gap: `\\[4pt]`.
    private mutating func rowBreak(style: Style) -> Piece {
      // A bracket after a space starts the next row instead.
      if index < source.count, source[index] == "[" { _ = optional(style: style) }
      skipSpaces()
      guard !source[index...].starts(with: Array(#"\end{"#)) else { return Piece() }
      // Each row wears the brackets, since text can't draw one as tall as the rows.
      let brackets = environments.last.flatMap { Self.brackets[$0] }
      let rows =
        bracket(brackets, opens: false, style: style)
        + run("\n", style: style, italic: false)
        + bracket(brackets, opens: true, style: style)
      return Piece(text: rows.text, spoken: ", ")
    }

    private mutating func bracket(_ brackets: (String, String)?, opens: Bool, style: Style)
      -> Piece
    {
      guard let brackets else { return Piece() }
      let bracket = run(opens ? brackets.0 : brackets.1, style: style, italic: false)
      return Piece(text: bracket.text)
    }

    /// KaTeX skips the spaces before an argument: `x^ 2` is x².
    private mutating func argument(style: Style) -> Piece {
      skipSpaces()

      guard index < source.count else {
        return Piece()
      }

      let character = source[index]

      if character == "\\" {
        return command(style: style)
      }

      index += 1
      return character == "{" ? parse(until: "}", style: style) : symbol(character, style: style)
    }

    /// A root's optional index (`\sqrt[3]{8}`), set raised before the radical: ³√8.
    private mutating func optional(style: Style) -> Piece {
      skipSpaces()

      guard index < source.count, source[index] == "[" else {
        return Piece()
      }

      index += 1
      return parse(until: "]", style: style)
    }

    private mutating func textArgument(style: Style, doubleStruck: Bool = false) -> Piece {
      skipSpaces()
      guard index < source.count, source[index] == "{" else { return Piece() }
      index += 1

      var result = Piece()
      while index < source.count, source[index] != "}" {
        switch source[index] {
        case "\\": result += command(style: style)
        case "{": result += textArgument(style: style, doubleStruck: doubleStruck)
        default:
          let start = index
          while index < source.count, !"\\{}".contains(source[index]) { index += 1 }
          let text = source[start..<index]
          let letters =
            doubleStruck ? String(text.map { Self.doubleStruck[$0] ?? $0 }) : String(text)
          result += run(letters, style: style, italic: false)
        }
      }
      if index < source.count { index += 1 }
      return result
    }

    private mutating func skipSpaces() {
      while index < source.count, Self.spaces.contains(source[index]) {
        index += 1
      }
    }

    private mutating func command(style: Style) -> Piece {
      index += 1
      var name = ""

      while index < source.count, source[index].isLetter {
        name.append(source[index])
        index += 1
      }

      if name.isEmpty {
        return escaped(style: style)
      }

      if let accent = Accent(rawValue: name) {
        let base = argument(style: style)
        return Piece(
          text: accented(base.text, with: accent.mark), spoken: " \(accent.spoken(base.said)) ")
      }

      if Self.functions.contains(name) {
        return function(name, style: style)
      }

      switch name {
      case "text", "mathrm", "textrm", "operatorname", "mbox", "textnormal":
        if name == "operatorname", index < source.count, source[index] == "*" { index += 1 }
        var word = textArgument(style: style)
        word.text[Word.self] = true
        return word
      case "mathit", "textit", "emph":
        return styled(argument(style: style), .emphasized)
      case "mathbf", "textbf", "boldsymbol", "bm":
        return styled(argument(style: style), .stronglyEmphasized)
      case "mathbb":
        return textArgument(style: style, doubleStruck: true)
      case "mathcal", "mathsf", "mathtt", "mathscr":
        return argument(style: style)
      case "underline", "boxed", "fbox", "cancel", "bcancel", "xcancel", "sout", "angl",
        "overbrace", "underbrace":
        let body =
          name == "fbox" ? textArgument(style: style) : argument(style: style)
        var result = body
        let spoken: String
        switch name {
        case "underline":
          result.text[AttributeScopes.SwiftUIAttributes.UnderlineStyleAttribute.self] = .single
          spoken = Words.underlined(body.said)
        case "sout":
          result.text[AttributeScopes.SwiftUIAttributes.StrikethroughStyleAttribute.self] = .single
          spoken = Words.cancelled(body.said)
        case "boxed", "fbox", "angl":
          let pad = run("\u{202F}", style: style, italic: false)
          result = (pad + body + pad).marked(name == "angl" ? .angle : .box)
          spoken = name == "angl" ? Words.actuarial(body.said) : Words.boxed(body.said)
        case "overbrace", "underbrace":
          result = body.marked(name == "overbrace" ? .overbrace : .underbrace)
          spoken = name == "overbrace" ? Words.overbrace(body.said) : Words.underbrace(body.said)
        default:
          result = body.marked(name == "cancel" ? .rising : name == "bcancel" ? .falling : .cross)
          spoken = Words.cancelled(body.said)
        }
        result.spoken = " \(spoken) "
        return result
      case "overset", "underset", "stackrel":
        let above = name != "underset"
        let label = argument(style: style.child(raised: above, label: true))
        let base = argument(style: style)
        let spoken = above ? Words.above(label.said, base.said) : Words.below(label.said, base.said)
        return Piece(text: base.stack(label).text, spoken: " \(spoken) ")
      case "xrightarrow":
        let below = optional(style: style.child(raised: false, label: true))
        let above = argument(style: style.child(raised: true, label: true))
        let arrow = run("⟶", style: style, italic: false)
        let top = above.said.isEmpty ? Words.arrow : Words.above(above.said, Words.arrow)
        let spoken = below.said.isEmpty ? top : Words.below(below.said, top)
        let gap = run("\u{2005}", style: style, italic: false)
        return Piece(
          text: (gap + arrow.stack(above).stack(below) + gap).text, spoken: " \(spoken) ")
      case "binom", "dbinom", "tbinom":
        let top = argument(style: style.child(raised: true))
        let bottom = argument(style: style.child(raised: false))
        return Piece(
          text: bracketed(top.stack(bottom), style: style).text,
          spoken: " \(Words.choose(top.said, bottom.said)) ")
      case "pmod":
        let gap = Piece(text: run("\u{2005}", style: style, italic: false).text, spoken: " ")
        var mod = run("mod", style: style, italic: false)
        mod.spoken = Words.modulo
        mod += gap + argument(style: style)
        return gap + bracketed(mod, style: style)
      case "not":
        let relation = argument(style: style)
        let negated = (relation.plain + "\u{0338}").precomposedStringWithCanonicalMapping
        return negated.unicodeScalars.count == 1
          ? run(negated, style: style, italic: false)
          : run("¬", style: style, italic: false) + relation
      case "frac", "dfrac", "tfrac", "cfrac":
        let start = index
        let numerator = argument(style: style)
        let denominator = argument(style: style)
        let text: AttributedString
        if numerator.short && denominator.short {
          index = start
          let raised = argument(style: style.child(raised: true))
          let lowered = argument(style: style.child(raised: false))
          text = (raised + run("⁄", style: style, italic: false) + lowered).text
        } else {
          let top = numerator.single(style) ? numerator : bracketed(numerator, style: style)
          let bottom =
            denominator.single(style) ? denominator : bracketed(denominator, style: style)
          text = (top + run("/", style: style, italic: false) + bottom).text
        }
        let fraction = Piece(
          text: text, spoken: " \(Words.fraction(numerator.said, denominator.said)) ")
        return followedByScript ? scriptBase(fraction, style: style) : fraction
      case "sqrt":
        return root(style: style)
      case "begin":
        let environment = textArgument(style: style).plain
        if environment == "array" { _ = textArgument(style: style) }
        environments.append(environment)
        return bracket(Self.brackets[environment], opens: true, style: style)
      case "end":
        let environment = textArgument(style: style).plain
        _ = environments.popLast()
        return bracket(Self.brackets[environment], opens: false, style: style)
      case "color", "textcolor":
        _ = textArgument(style: style)
        return Piece()
      case "left", "right", "middle", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr",
        "biggl", "biggr", "Biggl", "Biggr":
        // A dot is a side with no bracket: `\left.`.
        let start = index
        skipSpaces()
        if index < source.count, source[index] == "." { index += 1 } else { index = start }
        return Piece()
      case "displaystyle", "textstyle", "limits", "nolimits", "hline":
        return Piece()
      case "quad", "qquad":
        return run("  ", style: style, italic: false)
      default:
        if let symbol = Self.symbols[name] {
          return run(symbol, style: style, italic: false)
        }
        let unknown = Piece(
          text: run("?", style: style, italic: false).text, spoken: " \(Words.unknown) ")
        skipSpaces()
        guard index < source.count, source[index] == "{" else { return unknown }
        let body = argument(style: style)
        return unknown + bracketed(body, style: style)
      }
    }

    /// An escaped character (`\$`, `\%`, `\{`) or a spacing command (`\,`, `\;`, `\ `).
    private mutating func escaped(style: Style) -> Piece {
      guard index < source.count else {
        return Piece()
      }

      let character = source[index]
      index += 1

      if character == "\\", !environments.isEmpty {
        return rowBreak(style: style)
      }

      return switch character {
      case "!": Piece()
      case ",", ";", ":", " ", "\\": run(" ", style: style, italic: false)
      default: run(String(character), style: style, italic: false)
      }
    }

    private mutating func root(style: Style) -> Piece {
      let rootIndex = optional(style: style.child(raised: true))
      let radicand = argument(style: style)
      let radical = rootIndex + run("√", style: style, italic: false)

      let text =
        radicand.text.characters.count > 1
        ? radical + run("(", style: style, italic: false) + radicand
          + run(")", style: style, italic: false)
        : radical + radicand

      let spoken =
        switch rootIndex.said {
        case "", "2": Words.root(radicand.said)
        case "3": Words.cubeRoot(radicand.said)
        default: Words.nthRoot(rootIndex.said, radicand.said)
        }

      return Piece(text: text.text, spoken: " \(spoken) ")
    }

    /// KaTeX sets a thin space between a function and what it applies to: "sin x", but "sin(x)".
    private func function(_ name: String, style: Style) -> Piece {
      let next = source[index...].first { !Self.spaces.contains($0) }
      let piece = run(name, style: style, italic: false)

      guard let next, next.isLetter || next.isNumber || next == "\\" || next == "{" else {
        return piece
      }

      return piece + Piece(text: run("\u{2006}", style: style, italic: false).text, spoken: " ")
    }

    private func symbol(_ character: Character, style: Style) -> Piece {
      run(
        character == "-" ? "\u{2212}" : String(character), style: style, italic: character.isLetter)
    }

    private func run(_ text: String, style: Style, italic: Bool) -> Piece {
      var run = AttributedString(text)

      if italic {
        run.inlinePresentationIntent = .emphasized
        if source[index...].first(where: { !Self.spaces.contains($0) }) == "^" {
          run.tracking = UIFontMetrics(forTextStyle: .body).scaledValue(
            for: TypeStyle.body.size * style.size * 0.08)
        }
      }
      if style != .normal {
        run[Style.self] = style
        var font = TypeStyle.body
        font.size *= style.size
        run[AttributeScopes.SwiftUIAttributes.FontAttribute.self] = font.attributeFont
        run[AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] = style.baselineOffset
      }

      let spoken =
        switch text {
        case "⟶": " \(Words.arrow) "
        case "⌊": " \(Words.floor) "
        case "⌈": " \(Words.ceiling) "
        case "⌋", "⌉": " "
        case "⊻": " \(Words.xor) "
        case "∨": " \(Words.either) "
        case "∧": " \(Words.both) "
        case "∴": " \(Words.therefore) "
        case "∵": " \(Words.because) "
        case "∘": " \(Words.composed) "
        case "mod": " \(Words.modulo) "
        default: Self.spokenSymbols[text] ?? text
        }
      return Piece(text: run, spoken: spoken)
    }

    private func styled(_ piece: Piece, _ intent: InlinePresentationIntent) -> Piece {
      var styled = piece
      styled.text.inlinePresentationIntent = intent
      return styled
    }

    private func accented(_ text: AttributedString, with mark: Character) -> AttributedString {
      text.runs.reduce(into: AttributedString()) { result, run in
        let marked = text[run.range].characters.map { "\($0)\(mark)" }.joined()
        result += AttributedString(marked, attributes: run.attributes)
      }
    }

    static let spaces: Set<Character> = [" ", "\t", "\n", "\r", "\r\n"]

    static let relations: Set<String> = [
      "⟶", "⟵", "⟷", "⟹", "⟸", "⟺", "⇌", "⇋", "⊃", "⊇", "⊄", "⊅", "⊈", "⊉", "≰", "≱", "≢", "∋", "∌",
      "∤", "∦", "∴", "∵", "=", "<", ">", "≤", "≥", "≠", "≈", "≡", "∼", "≃", "≅", "∝", "→", "←", "↔",
      "⇒", "⇐",
      "⇔", "↦",
      "∈", "∉", "⊂", "⊆", "≪", "≫", "⩽", "⩾",
    ]
    static let binaryOperators: Set<String> = [
      "∖", "⊕", "⊗", "∨", "∧", "⊻", "mod", "+", "\u{2212}", "×", "÷", "·", "±", "∓", "∪", "∩", "∗",
      "⋆", "∘",
    ]

    /// Their scripts are where they start and end, never an index and a power.
    static let limitOperators: Set<Character> = ["∑", "∏", "∫", "∮"]

    static let brackets: [String: (String, String)] = [
      "pmatrix": ("(", ")"), "bmatrix": ("[", "]"), "Bmatrix": ("{", "}"),
      "vmatrix": ("|\u{00A0}", "\u{00A0}|"),
      "Vmatrix": ("‖\u{00A0}", "\u{00A0}‖"), "cases": ("{", ""),
    ]

    /// Marks an exponent attaches to its base, said as themselves ("90°", "f′").
    static let attachedMarks: Set<String> = ["°", "′", "″", "∗", "*", "+", "−"]

    /// A middle dot between numbers multiplies them: "times".
    static let spokenSymbols: [String: String] = ["·": "×"]

    static let functions: Set<String> = [
      "log", "ln", "lg", "sin", "cos", "tan", "sec", "csc", "cot", "arcsin", "arccos", "arctan",
      "sinh", "cosh", "tanh", "exp", "min", "max", "lim", "det", "gcd", "deg", "sup", "inf", "arg",
    ]

    static let doubleStruck: [Character: Character] = [
      "R": "ℝ", "N": "ℕ", "Z": "ℤ", "Q": "ℚ", "C": "ℂ",
    ]

    static let symbols: [String: String] = [
      "longrightarrow": "⟶", "longleftarrow": "⟵", "longleftrightarrow": "⟷", "Longrightarrow": "⟹",
      "Longleftarrow": "⟸", "Longleftrightarrow": "⟺", "rightleftharpoons": "⇌",
      "leftrightharpoons": "⇋", "gets": "←", "lvert": "|", "rvert": "|", "vert": "|", "Vert": "‖",
      "lVert": "‖", "rVert": "‖", "langle": "⟨", "rangle": "⟩", "lbrace": "{", "rbrace": "}",
      "setminus": "∖", "oplus": "⊕", "otimes": "⊗", "supset": "⊃", "supseteq": "⊇",
      "nsubseteq": "⊈", "nsupseteq": "⊉", "nleq": "≰", "ngeq": "≱", "nexists": "∄", "notni": "∌",
      "ni": "∋", "nmid": "∤", "nparallel": "∦", "impliedby": "⇐",
      "times": "×", "cdot": "·", "cdotp": "·", "div": "÷", "pm": "±", "mp": "∓", "ast": "∗",
      "star": "⋆", "leq": "≤", "le": "≤", "leqslant": "⩽", "geq": "≥", "ge": "≥", "geqslant": "⩾",
      "lt": "<", "gt": ">", "neq": "≠", "ne": "≠", "approx": "≈", "equiv": "≡", "sim": "∼",
      "simeq": "≃", "cong": "≅", "propto": "∝", "ll": "≪", "gg": "≫", "infty": "∞", "to": "→",
      "rightarrow": "→", "leftarrow": "←", "leftrightarrow": "↔", "uparrow": "↑", "downarrow": "↓",
      "mapsto": "↦", "Rightarrow": "⇒", "Leftarrow": "⇐", "Leftrightarrow": "⇔", "implies": "⇒",
      "iff": "⇔", "sum": "∑", "prod": "∏", "int": "∫", "oint": "∮", "partial": "∂", "nabla": "∇",
      "circ": "∘", "degree": "°", "angle": "∠", "triangle": "△", "square": "□", "perp": "⊥",
      "parallel": "∥", "mid": "∣", "in": "∈", "notin": "∉", "subset": "⊂", "subseteq": "⊆",
      "cup": "∪", "cap": "∩", "emptyset": "∅", "varnothing": "∅", "forall": "∀", "exists": "∃",
      "lfloor": "⌊", "rfloor": "⌋", "lceil": "⌈", "rceil": "⌉", "wedge": "∧", "vee": "∨",
      "veebar": "⊻", "therefore": "∴", "because": "∵", "mod": "mod", "bmod": "mod",
      "neg": "¬", "land": "∧", "lor": "∨", "ldots": "…", "cdots": "⋯", "dots": "…", "colon": ":",
      "percent": "%", "prime": "′", "checkmark": "✓", "ell": "ℓ", "hbar": "ℏ", "alpha": "α",
      "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε", "zeta": "ζ",
      "eta": "η", "theta": "θ", "vartheta": "ϑ", "iota": "ι", "kappa": "κ", "lambda": "λ",
      "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "rho": "ρ", "varrho": "ϱ", "sigma": "σ",
      "tau": "τ", "upsilon": "υ", "phi": "φ", "varphi": "φ", "chi": "χ", "psi": "ψ", "omega": "ω",
      "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ",
      "Upsilon": "Υ", "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω",
    ]
  }

  /// The words the web and Android say for a formula's structure, with their English and comments,
  /// so the translation step reuses their translations.
  fileprivate enum Words {
    static func boxed(_ value: String) -> String {
      String(
        localized: "\(value) in a box", table: "Player",
        comment: "Screen reader words for a boxed result in a formula.")
    }

    static func cancelled(_ value: String) -> String {
      String(
        localized: "\(value) crossed out", table: "Player",
        comment: "Screen reader words for a canceled factor or crossed out expression in a formula."
      )
    }

    static func underlined(_ value: String) -> String {
      String(
        localized: "\(value) underlined", table: "Player",
        comment: "Screen reader words for an underlined digit or expression in a formula.")
    }

    static func actuarial(_ value: String) -> String {
      String(
        localized: "\(value) with a top and right rule", table: "Player",
        comment: "Screen reader words for an actuarial angle in a formula.")
    }

    static func choose(_ value: String, _ base: String) -> String {
      String(
        localized: "\(value) choose \(base)", table: "Player",
        comment: "Screen reader words for a binomial coefficient in a formula.")
    }

    static func above(_ value: String, _ base: String) -> String {
      String(
        localized: "\(value) above \(base)", table: "Player",
        comment: "Screen reader words for a label above a symbol in a formula.")
    }

    static func below(_ value: String, _ base: String) -> String {
      String(
        localized: "\(value) below \(base)", table: "Player",
        comment: "Screen reader words for a label below a symbol in a formula.")
    }

    static func overbrace(_ value: String) -> String {
      String(
        localized: "brace above \(value)", table: "Player",
        comment: "Screen reader words for a brace above a group in a formula.")
    }

    static func underbrace(_ value: String) -> String {
      String(
        localized: "brace below \(value)", table: "Player",
        comment: "Screen reader words for a brace below a group in a formula.")
    }

    static var unknown: String {
      String(
        localized: "unknown symbol", table: "Player",
        comment: "Screen reader words for an unsupported math command in a formula.")
    }

    static var floor: String {
      String(
        localized: "floor of", table: "Player",
        comment: "Screen reader words for the opening floor bracket, rounding down in a formula.")
    }

    static var ceiling: String {
      String(
        localized: "ceiling of", table: "Player",
        comment: "Screen reader words for the opening ceiling bracket, rounding up in a formula.")
    }

    static var either: String {
      String(
        localized: "or", table: "Player",
        comment: "Screen reader words for logical disjunction in a formula.")
    }

    static var both: String {
      String(
        localized: "and", table: "Player",
        comment: "Screen reader words for logical conjunction in a formula.")
    }

    static var xor: String {
      String(
        localized: "exclusive or", table: "Player",
        comment: "Screen reader words for exclusive disjunction in a formula.")
    }

    static var therefore: String {
      String(
        localized: "therefore", table: "Player",
        comment: "Screen reader words for a conclusion in a formula.")
    }

    static var because: String {
      String(
        localized: "because", table: "Player",
        comment: "Screen reader words for a reason in a formula.")
    }

    static var arrow: String {
      String(
        localized: "right arrow", table: "Player",
        comment: "Screen reader words for a right-pointing arrow in a formula.")
    }

    static var composed: String {
      String(
        localized: "composed with", table: "Player",
        comment:
          "Screen reader words for the ring ∘ between two functions in a formula, said in its place between their names, as a math teacher reads the symbol aloud: \"f composed with g\"."
      )
    }

    static func fromTo(_ lower: String, _ upper: String) -> String {
      String(
        localized: "from \(lower) to \(upper)", table: "Player",
        comment:
          "[math] Screen reader words for the limits of a sum or an integral in a formula, said after its symbol: \"∫ from 0 to 2\"."
      )
    }

    static func over(_ lower: String) -> String {
      String(
        localized: "over \(lower)", table: "Player",
        comment:
          "Screen reader words for what a sum or an integral covers when it has no upper limit, said after its symbol: \"∑ over i\"."
      )
    }

    static func upTo(_ upper: String) -> String {
      String(
        localized: "up to \(upper)", table: "Player",
        comment:
          "Screen reader words for the upper limit of a sum or an integral that has no lower one, said after its symbol: \"∑ up to n\"."
      )
    }

    static var modulo: String {
      String(
        localized: "modulo", table: "Player",
        comment: "Screen reader words for a remainder operation in a formula.")
    }

    static var squared: String {
      String(
        localized: "squared", table: "Player",
        comment: "Screen reader words for a formula, said after its base: \"x squared\".")
    }

    static var cubed: String {
      String(
        localized: "cubed", table: "Player",
        comment: "Screen reader words for a formula, said after its base: \"x cubed\".")
    }

    static func power(_ exponent: String) -> String {
      String(
        localized: "to the power of \(exponent)", table: "Player",
        comment:
          "Screen reader words for an exponent, said after its base: \"2 to the power of 10\".")
    }

    static func sub(_ index: String) -> String {
      String(
        localized: "sub \(index)", table: "Player",
        comment: "Screen reader words for an index, said after its base: \"x sub 1\".")
    }

    static func fraction(_ numerator: String, _ denominator: String) -> String {
      String(
        localized: "\(numerator) over \(denominator)", table: "Player",
        comment: "Screen reader words for a fraction: \"1 over 4\".")
    }

    static func root(_ radicand: String) -> String {
      String(
        localized: "square root of \(radicand)", table: "Player",
        comment: "Screen reader words for a square root: \"square root of 2\".")
    }

    static func cubeRoot(_ radicand: String) -> String {
      String(
        localized: "cube root of \(radicand)", table: "Player",
        comment: "Screen reader words for a cube root: \"cube root of 8\".")
    }

    static func nthRoot(_ index: String, _ radicand: String) -> String {
      String(
        localized: "\(index)th root of \(radicand)", table: "Player",
        comment:
          "Screen reader words for a root with an index other than 2 or 3; {index} is a number such as 4 or a letter such as n: \"4th root of 16\", \"nth root of x\"."
      )
    }

    static func bar(_ base: String) -> String {
      String(
        localized: "\(base) bar", table: "Player",
        comment:
          "Screen reader words for a letter with a bar over it, such as a mean: \"x bar\".")
    }

    static func dot(_ base: String) -> String {
      String(
        localized: "\(base) dot", table: "Player",
        comment:
          "Screen reader words for a letter with a dot over it, a rate of change in physics: \"x dot\"."
      )
    }

    static func hat(_ base: String) -> String {
      String(
        localized: "\(base) hat", table: "Player",
        comment:
          "Screen reader words for a letter with a hat over it, such as an estimate: \"p hat\".")
    }

    static func tilde(_ base: String) -> String {
      String(
        localized: "\(base) tilde", table: "Player",
        comment: "Screen reader words for a letter with a tilde over it: \"x tilde\".")
    }

    static func vector(_ base: String) -> String {
      String(
        localized: "vector \(base)", table: "Player",
        comment: "Screen reader words for a letter with an arrow over it, a vector: \"vector v\".")
    }
  }
}
