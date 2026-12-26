package com.zoonk.schools.student.reading

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.schools.api.models.FinishReadingOutput
import com.zoonk.schools.data.ReadingStore
import com.zoonk.schools.data.ReadingTry
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.io.IOException
import kotlin.time.Duration.Companion.milliseconds

private const val TRIES = 4
private val WAIT = 800.milliseconds

internal enum class ReadingStep {
    Acquiring,

    /** The microphone is off for the app. */
    Blocked,
    Ending,

    /** They've read the same text many times today. */
    Enough,
    Failed,
    Ready,
    Reading,
}

/** One reading at a time: each piece goes out as it's cut, and the phone forgets it once it's sent. */
internal class ReadAloudViewModel(
    private val assignmentId: String,
    private val store: ReadingStore,
    private val microphone: Microphone,
) : ViewModel() {
    val text = store.text(assignmentId)

    var step by mutableStateOf(ReadingStep.Ready)
        private set

    /** How many words of the text were read so far. */
    var at by mutableIntStateOf(0)
        private set

    /** What a reading that just ended came to, until they read it again. */
    var result by mutableStateOf<FinishReadingOutput?>(null)
        private set

    /** They pressed "Read it again" over how it went last time. */
    var isAgain by mutableStateOf(false)
        private set

    private var reading: Job? = null

    val level get() = microphone.level
    val isBusy get() = step == ReadingStep.Acquiring || step == ReadingStep.Reading || step == ReadingStep.Ending

    fun readAgain() {
        result = null
        isAgain = true
    }

    fun block() = stopWith(ReadingStep.Blocked)

    /** [words] is how many the text has. The last one ends the reading. */
    fun start(words: Int) {
        if (isBusy) return
        step = ReadingStep.Acquiring
        at = 0
        reading =
            viewModelScope.launch {
                when (val started = store.start(assignmentId)) {
                    is MutationResult.Done -> read(started.value, words)
                    is MutationResult.Failed -> step = started.trouble()
                    MutationResult.Obsolete -> step = ReadingStep.Ready
                }
            }
    }

    private suspend fun read(
        started: ReadingTry,
        words: Int,
    ) = coroutineScope {
        val pieces = Channel<FloatArray>(Channel.UNLIMITED)
        val hearing =
            async {
                try {
                    microphone.listen { pieces.trySend(it) }
                    true
                } catch (_: IOException) {
                    false
                } finally {
                    pieces.close()
                }
            }
        step = ReadingStep.Reading
        var number = 0
        var isHeard = true
        for (piece in pieces) {
            val heard = hear(started, number++, writePiece(piece))
            if (heard == null) {
                isHeard = false
                break
            }
            at = maxOf(at, heard)
            if (heard >= words) stop()
        }
        microphone.stop()
        if (!isHeard || !hearing.await()) {
            step = ReadingStep.Failed
            return@coroutineScope
        }
        finish(started)
    }

    /** Null when it never got through. */
    private suspend fun hear(
        started: ReadingTry,
        number: Int,
        voice: ByteArray,
    ): Int? {
        repeat(TRIES) { tried ->
            if (tried > 0) delay(WAIT)
            when (val heard = store.hear(started, number, voice)) {
                is MutationResult.Done -> return heard.value
                is MutationResult.Failed -> if (heard.code == REFUSED) return null
                MutationResult.Obsolete -> return null
            }
        }
        return null
    }

    private suspend fun finish(started: ReadingTry) {
        step = ReadingStep.Ending
        when (val finished = store.finish(started)) {
            is MutationResult.Done -> {
                result = finished.value
                isAgain = false
                step = ReadingStep.Ready
            }

            is MutationResult.Failed -> {
                step = finished.trouble()
            }

            MutationResult.Obsolete -> {
                step = ReadingStep.Ready
            }
        }
    }

    /** They're done. What's still on its way is heard first. */
    fun stop() {
        if (step != ReadingStep.Reading) return
        step = ReadingStep.Ending
        microphone.stop()
    }

    /** The app is leaving the screen: nobody is heard behind it. */
    fun leave() {
        if (isBusy) stopWith(ReadingStep.Ready)
    }

    private fun stopWith(next: ReadingStep) {
        reading?.cancel()
        microphone.stop()
        step = next
    }

    override fun onCleared() = microphone.stop()

    private companion object {
        const val REFUSED = "REFUSED"
    }
}

private fun MutationResult.Failed.trouble(): ReadingStep {
    val reason = ((details as? JsonObject)?.get("reason") as? JsonPrimitive)?.contentOrNull
    return if (reason == "enoughForToday" || code == "TOO_MANY_TRIES") ReadingStep.Enough else ReadingStep.Failed
}
