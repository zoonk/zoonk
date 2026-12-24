package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LiveCallSdpResponse

/** One call's peer. Its events, loss and microphone samples arrive on the main thread. */
interface LiveCallTransport {
    suspend fun makeOffer(): String

    /** The answer says which model took the call, and so which wire the call speaks. */
    suspend fun accept(answer: LiveCallSdpResponse)

    /** What the learner typed, which the character answers aloud. */
    fun reply(text: String)

    /** Makes the character's answer to the learner's next words its last. */
    fun lastReply(text: String)

    /** Has the character say something now, whatever the learner does. False when the channel refused it, as one closing with a lost connection does. */
    fun say(text: String): Boolean

    /** Gives an exam's timed instruction, refused as [say] is. */
    fun instruct(text: String): Boolean

    fun setMuted(muted: Boolean)

    /** Closing the connection is what ends the call for the model: our server then settles it. */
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
