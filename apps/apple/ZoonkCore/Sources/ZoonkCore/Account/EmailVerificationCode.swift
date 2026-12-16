public struct EmailVerificationCode {
  public static let length = 6

  public var text = ""
  public private(set) var needsNewCode = false
  private var rejectedCode: String?

  public init(text: String = "") {
    self.text = text
  }

  public var normalized: String {
    text.filter(TextEdit.isDigit)
  }

  public var canSubmit: Bool {
    normalized.count == Self.length && !isRejected && !needsNewCode
  }

  private var isRejected: Bool {
    normalized == rejectedCode
  }

  public mutating func recordFailure(_ failure: AccountFailure?, for submittedCode: String) {
    if failure == .expiredCode || failure == .lockedCode {
      needsNewCode = true
    } else if failure == .invalidCode {
      rejectedCode = submittedCode
    }
  }

  public func displayedFailure(_ failure: AccountFailure?) -> AccountFailure? {
    switch failure {
    case nil, .invalidCode:
      isRejected ? .invalidCode : nil
    default:
      failure
    }
  }
}
