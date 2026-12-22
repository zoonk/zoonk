#if DEBUG
  /// `-ZOONK_DEBUG_STORE_UPDATE 1` stands in for an App Store with a newer version, which a build
  /// that isn't from it never has, to see the update screen against an API that asks for it.
  @Sendable
  func debugStoreHasUpdate(for installed: String) async -> Bool? {
    debugLaunchValue("ZOONK_DEBUG_STORE_UPDATE") == nil
      ? await AppStoreVersion.isNewer(than: installed) : true
  }
#endif
