package com.zoonk.android.feature.livecall

/** One call's peer. Its events, loss and microphone samples arrive on the main thread. */
interface LiveCallTransport {
    suspend fun makeOffer(): String

    suspend fun accept(answer: String)

    /** Whether the channel took [text]: one closing with a lost connection refuses it. */
    fun sendText(text: String): Boolean

    fun setMuted(muted: Boolean)

    /** Closing the connection is what ends the call for Google: our server then settles it. */
    fun close()
}

/** What a call's peer reports. */
class LiveCallSignals(
    val onEvent: (LiveCallEvent) -> Unit,
    /** The connection went away without the app closing it. */
    val onLost: () -> Unit,
    /** A sample of the learner's microphone, and whether it heard a voice. */
    val onSample: (voiced: Boolean) -> Unit,
)

fun interface LiveCallTransports {
    /** Without [microphone], the call sends silence, since a call always sends an audio track. */
    fun create(
        microphone: Boolean,
        signals: LiveCallSignals,
    ): LiveCallTransport
}
