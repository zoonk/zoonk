#if targetEnvironment(simulator) || targetEnvironment(macCatalyst)
  import Darwin

  /// A simulator and the Mac's unit tests give the main thread 8 MB of stack and an iPhone 1 MB, so
  /// a screen too big for a phone opened in every test. Closes off what a phone doesn't have, so it
  /// crashes here too. Unoptimized code needs more stack than the app learners get, so a Debug build
  /// crashes well before theirs would.
  func limitStackToPhone() {
    let phone = 1 << 20
    let size = pthread_get_stacksize_np(pthread_self())
    guard size > phone else { return }
    mprotect(pthread_get_stackaddr_np(pthread_self()) - size, size - phone, PROT_NONE)
  }
#endif
