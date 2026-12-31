#if targetEnvironment(simulator)
  import Darwin

  /// A simulator gives the main thread 8 MB of stack and an iPhone 1 MB, so a screen too big for a
  /// phone opened in every test. Closes off what a phone doesn't have, so it crashes here too.
  func limitStackToPhone() {
    let phone = 1 << 20
    let size = pthread_get_stacksize_np(pthread_self())
    guard size > phone else { return }
    mprotect(pthread_get_stackaddr_np(pthread_self()) - size, size - phone, PROT_NONE)
  }
#endif
