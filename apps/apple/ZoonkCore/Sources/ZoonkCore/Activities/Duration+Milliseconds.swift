extension Duration {
  /// Whole milliseconds, as the API takes the time spent on an answer.
  public var milliseconds: Int {
    let (seconds, attoseconds) = components
    return Int(seconds) * 1000 + Int(attoseconds / 1_000_000_000_000_000)
  }
}
