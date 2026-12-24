import Testing

/// Waits for what a flow does by itself, for two seconds at most.
@MainActor
func eventually(_ isTrue: () -> Bool) async throws {
  for _ in 0..<400 where !isTrue() { try await Task.sleep(for: .milliseconds(5)) }
  try #require(isTrue())
}
