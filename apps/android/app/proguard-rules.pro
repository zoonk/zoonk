# WebRTC's native code calls its Java classes by name.
-keep class livekit.org.webrtc.** { *; }

# A shown failure's report names the exception behind it (`failure.cause`), which R8 would otherwise rename.
-keepnames class * extends java.lang.Throwable
