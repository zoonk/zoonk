import Foundation

/// Mirrors core's `gradeStepAnswer`, so feedback is instant. When the server's verdict differs,
/// it replaces this one (`LessonPlayerState.confirm`).
public struct LocalGrade: Codable, Hashable, Sendable {
  public let isCorrect: Bool
  public let answerText: String?
  public let correctAnswer: String?
  public let feedback: String?

  public init(isCorrect: Bool, answerText: String?, correctAnswer: String?, feedback: String?) {
    self.isCorrect = isCorrect
    self.answerText = answerText
    self.correctAnswer = correctAnswer
    self.feedback = feedback
  }
}

public enum LessonGrading {
  /// Past this, a check the server is still grading says so (main's `CHECK_BOUNDS.slowMs`).
  public static let slowCheck = Duration.seconds(15)

  /// Nil for answers only the server grades and for an answer that doesn't fit the screen.
  public static func grade(
    _ answer: LessonAnswer,
    step: LessonStep,
    locale: Locale,
    gradeActivity: ((ActivityStepContent, ActivityAnswer) -> Bool)? = nil
  ) -> LocalGrade? {
    switch (step.content, answer) {
    case (.hook(let content), .hookGuess(let optionId)):
      return gradeHook(content, optionId: optionId)
    case (.check(let content), .check(let optionId)):
      return gradeOptions(
        content.options.map { ($0.id, $0.text, $0.isCorrect, $0.reason) }, optionId: optionId)
    case (.activity(let content), .activity(let activityAnswer)):
      let grade = gradeActivityAnswer(
        content, answer: activityAnswer, locale: locale, gradeInteraction: gradeActivity)

      // A situation's move is never a verdict: what it caused is the reply, with no right answer.
      guard content.situation != nil else { return grade }

      return LocalGrade(
        isCorrect: grade?.isCorrect ?? true, answerText: grade?.answerText,
        correctAnswer: nil, feedback: grade?.feedback)
    case (.simulation(let content), .simulation(let choices, let optionId)):
      return gradeTwist(content, choices: choices, optionId: optionId, locale: locale)
    case (.spokenAnswer(_, let listening?), .listening):
      return gradeExercise(listening, answer: answer)
    case (.language(let exercise, _), _):
      return gradeExercise(exercise, answer: answer)
    default:
      return nil
    }
  }

  /// Core's `gradeSimulationTwist`: only a twist screen has an answer, replayed on the situation's
  /// seeded state with the twist's facts.
  static func gradeTwist(
    _ content: SimulationContent, choices: [SituationChoice]?, optionId: String?, locale: Locale
  ) -> LocalGrade? {
    let situation = content.situation

    guard let twist = content.twist,
      let grade = SituationEngine.gradeTwist(
        situation, twistId: twist.id, choices: choices, optionId: optionId)
    else {
      return nil
    }

    let context = SituationEngine.Context(facts: twist.facts)

    switch twist {
    case .predict(let predict):
      let run = SituationEngine.ended(situation, predict.choices, context: context)
      let reading = situation.readings.first { $0.id == predict.reading }
      let value = run.flatMap {
        SituationEngine.readValue(situation, $0.state, readingId: predict.reading)
      }
      let text = { (id: String?) in predict.options.first { $0.id == id }?.text }

      return LocalGrade(
        isCorrect: grade.isCorrect, answerText: text(optionId),
        correctAnswer: grade.isCorrect ? nil : text(grade.correctOptionId),
        feedback: reading.flatMap { reading in
          value.map {
            "\(reading.label): \(SituationEngine.format(situation, reading: reading, value: $0, locale: locale))"
          }
        })
    case .plan:
      let run = SituationEngine.ended(situation, choices ?? [], context: context)
      let labels = (choices ?? []).map { choice in
        situation.beats.first { $0.id == choice.beat }?.moves.first { $0.id == choice.move }?
          .label ?? choice.move
      }

      return LocalGrade(
        isCorrect: grade.isCorrect,
        answerText: labels.isEmpty ? nil : labels.joined(separator: " → "), correctAnswer: nil,
        feedback: run.map {
          SituationEngine.fill(
            "\($0.outcome.title) \($0.outcome.text)", situation: situation, state: $0.state,
            turn: $0.outcomeTurn, facts: twist.facts, locale: locale)
        })
    }
  }

  /// A hook's guess reveals the answer whatever the pick; the reveal is the why, or the picked
  /// move's own consequence on a decision.
  static func gradeHook(_ content: HookContent, optionId: String) -> LocalGrade? {
    guard let options = content.options, let picked = options.first(where: { $0.id == optionId })
    else {
      return nil
    }

    return LocalGrade(
      isCorrect: picked.isCorrect,
      answerText: picked.text,
      // A situation's decision is never a verdict: what the move caused is the reply.
      correctAnswer: picked.isCorrect || content.situation != nil
        ? nil : options.first(where: \.isCorrect)?.text,
      feedback: picked.consequence?.feedback ?? content.reveal)
  }

  /// "I don't know yet" on the opening guess: the answer without a pick.
  public static func revealHook(_ content: HookContent) -> LocalGrade? {
    guard let answer = content.options?.first(where: \.isCorrect) else {
      return nil
    }

    return LocalGrade(
      isCorrect: false, answerText: nil, correctAnswer: answer.text, feedback: content.reveal)
  }

  private static func gradeOptions(
    _ options: [(id: String, text: String, isCorrect: Bool, reason: String?)], optionId: String
  ) -> LocalGrade? {
    guard let picked = options.first(where: { $0.id == optionId }) else {
      return nil
    }

    return LocalGrade(
      isCorrect: picked.isCorrect,
      answerText: picked.text,
      correctAnswer: picked.isCorrect ? nil : options.first(where: \.isCorrect)?.text,
      feedback: picked.reason)
  }

  private static func gradeActivityAnswer(
    _ content: ActivityStepContent,
    answer: ActivityAnswer,
    locale: Locale,
    gradeInteraction: ((ActivityStepContent, ActivityAnswer) -> Bool)?
  ) -> LocalGrade? {
    switch content.check {
    case .choice(_, let options, _, _):
      guard answer.kind == "choice", let optionId = answer.optionId else {
        return nil
      }

      return gradeOptions(
        options.map { ($0.id, $0.text, $0.isCorrect, $0.reason) }, optionId: optionId)
    case .numeric(_, let expected, let tolerance, let unit, let explanation, _, _):
      guard let value = answer.number else {
        return nil
      }

      let isCorrect = isNumericAnswerRight(
        value, expected: expected, tolerance: tolerance, minTolerance: content.minTolerance)
      let checked = checkedNumber(value, in: content, isCorrect: isCorrect)
      let right = content.roundedAnswer ?? ActivityRoundedAnswer(places: nil, value: expected)
      let rightDigits =
        right.places
        ?? exactFractionDigitsFor(expected: expected, tolerance: tolerance, value: value)

      return LocalGrade(
        isCorrect: isCorrect,
        answerText: ActivityNumberFormat.format(
          checked.value, unit: unit, digits: checked.digits, locale: locale),
        correctAnswer: isCorrect
          ? nil
          : ActivityNumberFormat.format(
            right.value, unit: unit, digits: rightDigits, locale: locale),
        feedback: explanation)
    case .interaction(let explanation):
      guard let gradeInteraction else {
        return nil
      }

      return LocalGrade(
        isCorrect: gradeInteraction(content, answer), answerText: nil, correctAnswer: nil,
        feedback: explanation)
    }
  }

  /// A typed number is right within the check's tolerance, the template's floor the screen
  /// carries, or rounded to the places the learner typed ("12" for 11.88%), since a check stores no
  /// precision to hold the learner to.
  public static func isNumericAnswerRight(
    _ value: Double, expected: Double, tolerance: ActivityCheck.Tolerance,
    minTolerance: ActivityCheck.Tolerance?
  ) -> Bool {
    let tolerances = [tolerance] + [minTolerance].compactMap { $0 }

    return tolerances.contains { isWithin(value, of: expected, tolerance: $0) }
      || isRoundedAnswer(value, expected: expected)
  }

  /// Core's `getCheckedAnswerDigits`: a checked number is written at the hint's places while the
  /// rounded number keeps its grade, else at the fewest digits that do, so it never reads as the
  /// other verdict. Returns the number rounded to those digits.
  public static func checkedNumber(
    _ value: Double, in content: ActivityStepContent, isCorrect: Bool
  ) -> (value: Double, digits: Int) {
    let ownDigits = countDecimalPlaces(value)

    guard case .numeric(_, let expected, let tolerance, _, _, _, _) = content.check else {
      return (value, ownDigits)
    }

    let keepsGrade = { (places: Int) in
      isNumericAnswerRight(
        roundToPlaces(value, places), expected: expected, tolerance: tolerance,
        minTolerance: content.minTolerance) == isCorrect
    }

    if let hint = content.roundedAnswer?.places, keepsGrade(hint) {
      return (roundToPlaces(value, hint), hint)
    }

    let from = exactFractionDigitsFor(expected: expected, tolerance: tolerance, value: value)
    let digits = (from..<max(from, ownDigits)).first(where: keepsGrade) ?? max(from, ownDigits)
    return (roundToPlaces(value, digits), digits)
  }

  /// Core's `roundToPlaces`: half away from zero on the number as written, as the web's formatter
  /// rounds it (251.495 is 251.5, though the double sits just below it).
  public static func roundToPlaces(_ value: Double, _ places: Int) -> Double {
    guard
      var decimal = Decimal(string: numberText(value), locale: Locale(identifier: "en_US_POSIX"))
    else {
      return value
    }

    var rounded = Decimal()
    NSDecimalRound(&rounded, &decimal, places, .plain)
    // `NSDecimalNumber.doubleValue` lands beside the nearest double (0.14 reads 0.13999999999999999).
    return Double(rounded.description) ?? value
  }

  /// Core's `withinTolerance`: relative slack takes rounded boundaries without overwhelming a
  /// small unit's tolerance.
  private static func isWithin(
    _ value: Double, of expected: Double, tolerance: ActivityCheck.Tolerance
  ) -> Bool {
    let allowed =
      tolerance.kind == .absolute ? tolerance.value : tolerance.value * abs(expected)
    let distance = abs(value - expected)
    let slack = 1e-9 * max(abs(expected), abs(value), allowed)

    return distance <= allowed + slack || distance <= 1e-9 * max(1, abs(expected))
  }

  /// `@zoonk/utils`' `isRoundedAnswer`: the expected answer rounded to the places typed, keeping
  /// two significant digits at least, so "0" for 0.4 or "10" for 11.88 isn't right.
  public static func isRoundedAnswer(_ value: Double, expected: Double) -> Bool {
    guard countSignificantDigits(value) >= 2 else {
      return false
    }

    let halfPlace = 0.5 * pow(10, -Double(countDecimalPlaces(value)))
    return abs(value - expected) <= halfPlace * (1 + 1e-9)
  }

  /// Decimal places a number has as typed: 0.667 has 3, 2 has none, 1e-7 has 7.
  public static func countDecimalPlaces(_ value: Double) -> Int {
    let parts = numberText(abs(value)).split(separator: "e-", omittingEmptySubsequences: false)
    let places = parts[0].split(separator: ".").dropFirst().first?.count ?? 0
    return places + (parts.count > 1 ? Int(parts[1]) ?? 0 : 0)
  }

  /// Significant digits as typed: 12 and 0.38 have 2, 0.4 and 10 have 1, 0 has none.
  private static func countSignificantDigits(_ value: Double) -> Int {
    let mantissa = numberText(abs(value)).split(separator: "e").first.map(String.init) ?? ""
    let digits = mantissa.replacingOccurrences(of: ".", with: "").drop { $0 == "0" }
    let significant =
      mantissa.contains(".")
      ? Substring(digits)
      : digits.dropLast(
        digits.reversed().prefix { $0 == "0" }.count)
    return significant.count
  }

  /// A number written as JavaScript's `String(number)` writes it, which core counts places in:
  /// "12", not Swift's "12.0".
  private static func numberText(_ value: Double) -> String {
    let text = "\(value)"
    return text.hasSuffix(".0") ? String(text.dropLast(2)) : text
  }

  public static func gradeExercise(_ exercise: LanguageExercise, answer: LessonAnswer)
    -> LocalGrade?
  {
    switch (exercise.kind, answer) {
    case (.multipleChoice, .multipleChoice(let optionId)):
      let options = exercise.content.options ?? []
      let picked = options.first { $0.id == optionId }
      return LocalGrade(
        isCorrect: picked?.isCorrect ?? false,
        answerText: picked?.text,
        correctAnswer: options.first(where: \.isCorrect)?.text,
        feedback: picked?.feedback)
    case (.translation, .translation(let optionId)):
      guard let word = exercise.word else {
        return nil
      }

      return LocalGrade(
        isCorrect: word.id == optionId,
        answerText: exercise.translationOptions.first { $0.id == optionId }?.word,
        correctAnswer: word.word,
        feedback: nil)
    case (.fillBlank, .fillBlank(let userAnswers)):
      let answers = exercise.content.answers ?? []
      let template = exercise.content.template ?? ""
      let isCorrect =
        answers.count == userAnswers.count
        && zip(answers, userAnswers).allSatisfy {
          $0.lowercased() == $1.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        }

      return LocalGrade(
        isCorrect: isCorrect,
        answerText: fillBlankSentence(template, answers: userAnswers),
        correctAnswer: fillBlankSentence(template, answers: answers),
        feedback: exercise.content.feedback)
    case (.reading, .reading(let words)), (.reply, .reply(let words)),
      (.listening, .listening(let words)):
      guard let sentence = exercise.sentence, let expected = arrangedWords(exercise) else {
        return nil
      }

      let isListening = exercise.kind == .listening
      let text = normalizePunctuation(isListening ? sentence.translation : sentence.sentence)
      let joiner = text.contains(" ") ? "\u{0}" : ""
      let key = arrangementKey(words, joiner: joiner)
      let isLessonOrder = key == arrangementKey(expected, joiner: joiner)
      let otherOrders = isListening ? sentence.otherTranslationOrders : sentence.otherSentenceOrders
      let isCorrect =
        isLessonOrder || otherOrders.contains { arrangementKey($0, joiner: joiner) == key }

      // A reply no listed order matches may still be right where it was sent, which only the
      // server judges.
      if !isCorrect && (sentence.ordersPending || exercise.kind == .reply) {
        return nil
      }

      // Right in another order, the verdict still shows the lesson's own version.
      return LocalGrade(
        isCorrect: isCorrect,
        answerText: words.joined(separator: exercise.kind == .reply && joiner.isEmpty ? "" : " "),
        correctAnswer: isLessonOrder ? nil : isListening ? sentence.translation : sentence.sentence,
        feedback: sentence.explanation)
    case (.matchColumns, .matchColumns(let pairs, let mistakes)):
      let expected = (exercise.content.pairs ?? []).map {
        LessonAnswer.Pair(left: $0.left, right: $0.right)
      }

      let complete = pairCounts(expected) == pairCounts(pairs)
      return LocalGrade(
        isCorrect: complete
          && (mistakes == 0 || correctedMatch(total: expected.count, mistakes: mistakes)),
        answerText: pairs.map { "\($0.left) → \($0.right)" }.joined(separator: "; "),
        correctAnswer: nil,
        feedback: nil)
    default:
      return nil
    }
  }

  /// The reply a right answer built, as the lesson writes it: its sentence, or the other accepted
  /// order the tiles matched. An answer the server accepted from orders this copy of the lesson
  /// loaded without reads as its tiles do.
  public static func sentReply(_ exercise: LanguageExercise, answer: LessonAnswer) -> String? {
    guard exercise.kind == .reply, case .reply(let words) = answer,
      let sentence = exercise.sentence, let expected = arrangedWords(exercise)
    else { return nil }

    let separator = normalizePunctuation(sentence.sentence).contains(" ") ? " " : ""
    let joiner = separator.isEmpty ? "" : "\u{0}"
    let key = arrangementKey(words, joiner: joiner)

    if key == arrangementKey(expected, joiner: joiner) {
      return sentence.sentence
    }

    if let other = sentence.otherSentenceOrders.first(where: {
      arrangementKey($0, joiner: joiner) == key
    }) {
      return other.joined(separator: separator)
    }

    let options = exercise.wordBankOptions
    return words.map { word in options.first { $0.word == word }?.tileWord ?? word }
      .joined(separator: separator)
  }

  public static func fillBlankSentence(_ template: String, answers: [String]) -> String {
    template.components(separatedBy: "[BLANK]").enumerated().map { index, segment in
      segment + (index < answers.count ? answers[index] : "")
    }.joined()
  }

  public static func correctedMatch(total: Int, mistakes: Int) -> Bool {
    total >= 5 && mistakes == 1
  }

  private static func pairCounts(_ pairs: [LessonAnswer.Pair]) -> [LessonAnswer.Pair: Int] {
    Dictionary(pairs.map { ($0, 1) }, uniquingKeysWith: +)
  }

  /// The words core checks an arranged answer against. A reading builds the sentence it translates,
  /// in the words the server split it into (its tiles), so text without spaces splits as core
  /// splits it; a listening builds the translation of what it plays, in the learner's language.
  public static func arrangedWords(_ exercise: LanguageExercise, correctAnswer: String? = nil)
    -> [String]?
  {
    guard let sentence = exercise.sentence else {
      return nil
    }

    if exercise.kind == .listening {
      return segmentWords(correctAnswer ?? sentence.translation)
    }
    if let correctAnswer, correctAnswer != sentence.sentence {
      return segmentWords(correctAnswer)
    }
    return exercise.sentenceWordOptions.map(\.word)
  }

  /// Right or wrong for each placed tile, as main's answer row marks them. A verdict the server
  /// couldn't give leaves the row unmarked.
  public static func arrangedWordMarks(
    _ words: [String], exercise: LanguageExercise, result: LessonStepResult
  ) -> [Bool]? {
    guard result.checked,
      let expected = arrangedWords(exercise, correctAnswer: result.correctAnswer)
    else { return nil }
    return arrangedWordMarks(words, expected: expected, isCorrect: result.isCorrect)
  }

  public static func arrangedWordMarks(_ words: [String], expected: [String], isCorrect: Bool)
    -> [Bool]
  {
    if isCorrect { return Array(repeating: true, count: words.count) }
    return AnswerDiff.marks(words, expected: expected, key: wordKey)
  }

  /// Core's `matchesAcceptedArrangeWords`: the same words in the same order, or for text written
  /// without spaces the same letters, however its tiles split them.
  private static func arrangementKey(_ words: [String], joiner: String) -> String {
    words.map(wordKey).joined(separator: joiner)
  }

  /// Core's `normalizeArrangeWord`: punctuation and case never decide an arranged answer.
  private static func wordKey(_ word: String) -> String {
    var kept = String.UnicodeScalarView()
    kept.append(
      contentsOf: word.unicodeScalars.filter { $0.properties.isWhitespace || isWordCharacter($0) })
    return String(kept).lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// JavaScript's `\p{L}`, `\p{M}` and `\p{N}`.
  public static func isWordCharacter(_ scalar: Unicode.Scalar) -> Bool {
    switch scalar.properties.generalCategory {
    case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
      .nonspacingMark, .spacingMark, .enclosingMark,
      .decimalNumber, .letterNumber, .otherNumber:
      true
    default:
      false
    }
  }

  /// A sentence in the learner's language split into words as core's `segmentLearnerWords` splits
  /// it: at spaces, with punctuation kept on its word, and without a space it's one word, as core
  /// keeps "Mexa-se!" whole. Japanese, the one app language without spaces, splits into phrases.
  public static func segmentWords(_ text: String) -> [String] {
    let normalized = normalizePunctuation(text)

    guard normalized.contains(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/) else {
      return normalized.split(separator: " ").map(String.init)
    }

    return normalized.split(whereSeparator: \.isWhitespace).flatMap { japanesePhrases(String($0)) }
  }

  /// Spaces before punctuation go, so "Oui !" is one word.
  public static func normalizePunctuation(_ text: String) -> String {
    text.replacing(/\s+(?=[!?.,;:。、！？؟])/, with: "")
  }

  private enum PhraseScript {
    case hiragana, katakana, other
  }

  /// By the character's first scalar, as core reads each code point: "ﾊﾞ" is one character here.
  private static func phraseScript(_ character: Character) -> PhraseScript? {
    let text = character.unicodeScalars.first.map { String($0) } ?? ""

    guard text.wholeMatch(of: /\p{Lm}/) == nil, text.wholeMatch(of: /[\p{L}\p{N}]/) != nil else {
      return nil
    }

    if text.wholeMatch(of: /\p{Script=Hiragana}/) != nil {
      return .hiragana
    }

    return text.wholeMatch(of: /\p{Script=Katakana}/) != nil ? .katakana : .other
  }

  /// Core's `splitJapanesePhrases`: a kanji, katakana or Latin word with the kana after it ("駅まで").
  private static func japanesePhrases(_ text: String) -> [String] {
    var phrases: [String] = []
    var previous: PhraseScript?

    for character in text {
      let script = phraseScript(character)
      let opens =
        character.unicodeScalars.first.map { String($0) }?.wholeMatch(of: /[\p{Ps}\p{Pi}]/) != nil
      let startsWord = script != nil && script != .hiragana && previous != script

      if phrases.isEmpty || opens || (startsWord && previous != nil) {
        phrases.append(String(character))
      } else {
        phrases[phrases.count - 1].append(character)
      }

      previous = opens ? nil : (script ?? previous)
    }

    return phrases.flatMap { phrase in
      guard
        let time = phrase.prefixMatch(
          of:
            /^(?!毎日新聞|毎日曜|明日香|明日葉|今日子(?!供|ども))(?:毎日|毎朝|今日|昨日|明日|先週|今週|来週)(?!(?:中|的|分|版|号|末)(?!\p{Script=Han}))[,、，]*(?=[\p{Script=Han}\p{Script=Latin}\p{N}])/
        )?.0
      else { return [phrase] }

      return [String(time), String(phrase.dropFirst(time.count))]
    }
  }
}

extension HookContent.Consequence {
  /// What the move caused, then the sentence of the lesson it rests on, with its source and what it
  /// decides.
  var feedback: String {
    guard let quote else {
      return text
    }

    let note = [quote.source, quote.limit].compactMap { $0 }.joined(separator: " · ")
    return [text, "“\(quote.text)”", note].filter { !$0.isEmpty }.joined(separator: "\n\n")
  }
}
