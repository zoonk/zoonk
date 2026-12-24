package com.zoonk.android.feature.audio

import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PressFocus
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictHeaderAction
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.rememberPressFocus
import com.zoonk.android.ui.scaffold.BarBandFoot
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import java.util.UUID

/** Where a wrong take's "I said it right" stands. */
sealed interface DisputeStep {
    /** The verdict offers "I said it right". */
    data object Open : DisputeStep

    /** Asked; the action waits for the server's word and can't be tapped again. */
    data object Asking : DisputeStep

    /** The take doesn't count: the bar says "Not counted" and asks once for its [recording]. */
    data class Disputed(
        val recording: RecordingAsk,
    ) : DisputeStep

    /** The take had counted already: its verdict stays, without the action. */
    data object Counted : DisputeStep
}

/** Why "I said it right" didn't take the take back, said in the bar's note until the verdict goes. */
enum class DisputeNotice {
    /** The request didn't get through; the action is back to tap again. */
    Failed,

    /** The take had counted already, so its verdict stands. */
    Counted,
}

/** The bar's one ask after a dispute: send the take's recording so the team can listen to it. */
enum class RecordingAsk {
    /** No ask: the server keeps no more recordings for this learner, or the take's bytes are gone. */
    Absent,
    Offered,
    Sending,
    Sent,
    Failed,
}

/**
 * A wrong spoken take that can still be disputed ([takeId] is its grade's `disputeId`), with the [recording] that was graded,
 * which is sent only on "Send recording". A screen holds one until its verdict is dismissed, so the bytes go with it. Both
 * requests outlive the screen that asked: the learner's tap reaches the server even when they close it at once.
 */
@Stable
class TakeDispute(
    val takeId: UUID,
    private var recording: VoiceRecording?,
) {
    val localTake: VoiceRecording? get() = recording?.takeIf { step == DisputeStep.Open }

    var step: DisputeStep by mutableStateOf(DisputeStep.Open)
        private set

    /** What the bar's note says about the last "I said it right" that didn't take the take back. */
    var notice: DisputeNotice? by mutableStateOf(null)
        private set

    /** True when the take no longer counts, so the screen takes back what it counted. Asks once at a time. */
    suspend fun dispute(takes: SpokenTakes): Boolean {
        if (step != DisputeStep.Open) return false
        step = DisputeStep.Asking
        notice = null
        val answer = withContext(NonCancellable) { takes.dispute(takeId) }
        val disputed = (answer as? MutationResult.Done)?.value
        step =
            when (disputed) {
                is DisputeAnswer.Disputed -> {
                    if (!disputed.recordingWanted) recording = null
                    DisputeStep.Disputed(if (recording == null) RecordingAsk.Absent else RecordingAsk.Offered)
                }

                DisputeAnswer.Counted -> {
                    recording = null
                    notice = DisputeNotice.Counted
                    DisputeStep.Counted
                }

                // A failure gives the action back and says so; a session that ended has nothing to show.
                null -> {
                    if (answer is MutationResult.Failed) notice = DisputeNotice.Failed
                    DisputeStep.Open
                }
            }
        return disputed is DisputeAnswer.Disputed
    }

    /** "Send recording", or its "Try sending again": the same bytes that were graded. */
    suspend fun sendRecording(takes: SpokenTakes) {
        val ask = (step as? DisputeStep.Disputed)?.recording
        if (ask != RecordingAsk.Offered && ask != RecordingAsk.Failed) return
        val take = recording
        if (take == null) {
            step = DisputeStep.Disputed(RecordingAsk.Absent)
            return
        }
        step = DisputeStep.Disputed(RecordingAsk.Sending)
        val sent = withContext(NonCancellable) { takes.sendRecording(takeId, take) }
        val kept = (sent as? MutationResult.Done)?.value
        if (kept != null) recording = null
        step =
            DisputeStep.Disputed(
                when (kept) {
                    true -> RecordingAsk.Sent
                    false -> RecordingAsk.Absent
                    null -> RecordingAsk.Failed
                },
            )
    }

    /** Whether the graded bytes are still held: only until the server kept them, or said it won't. */
    val holdsRecording: Boolean get() = recording != null
}

/** Where TalkBack and the keyboard go once the control the learner pressed in the bar gives way. */
@Stable
class DisputeFocus internal constructor(
    internal val verdict: PressFocus,
    internal val recording: PressFocus,
)

/**
 * One take's focus moves: from "I said it right" to the verdict that replaces it, and from "Send recording" to what it
 * became, each once, so TalkBack reads the new verdict once and the learner's place doesn't drop.
 */
@Composable
fun rememberDisputeFocus(dispute: TakeDispute?): DisputeFocus? {
    dispute ?: return null
    val step = dispute.step
    return key(dispute.takeId) {
        DisputeFocus(
            verdict =
                rememberPressFocus(
                    when (step) {
                        DisputeStep.Open, DisputeStep.Asking -> "action"
                        is DisputeStep.Disputed -> "disputed"
                        DisputeStep.Counted -> "counted"
                    },
                ),
            recording =
                rememberPressFocus(
                    when ((step as? DisputeStep.Disputed)?.recording) {
                        RecordingAsk.Offered, RecordingAsk.Sending, RecordingAsk.Failed, null -> "button"
                        RecordingAsk.Sent, RecordingAsk.Absent -> "done"
                    },
                ),
        )
    }
}

/**
 * "I said it right", as the wrong verdict's header action, while the take can be disputed; it waits in place while asked.
 * Nothing once the take counted.
 */
@Composable
fun SaidItRight(
    dispute: TakeDispute?,
    focus: DisputeFocus?,
    onDispute: () -> Unit,
) {
    val step = dispute?.step ?: return
    if (step != DisputeStep.Open && step != DisputeStep.Asking) return
    VerdictHeaderAction(
        label = stringResource(R.string.audio_said_it_right),
        onClick = {
            focus?.verdict?.press()
            onDispute()
        },
        busy = step == DisputeStep.Asking,
    )
}

/** On a verdict's header that the pressed "I said it right" gave way to, so focus lands on the verdict. */
fun Modifier.disputeVerdictFocus(
    dispute: TakeDispute?,
    focus: DisputeFocus?,
): Modifier {
    val step = dispute?.step
    if (focus == null || step == DisputeStep.Open || step == DisputeStep.Asking) return this
    return focusMoveTarget(focus.verdict.requester).focusable().semantics(mergeDescendants = true) {}
}

/**
 * The bar after "I said it right" (main's): neutral, the dot and "Not counted", without the answer, the reason or what we
 * heard; its one free line asks for the take's recording, with one button on its own line under it, which Continue declines.
 * The button is the band's foot, so it stays in reach when the band's words scroll. With no ask ([RecordingAsk.Absent], or
 * no [dispute] on a verdict looked at again), "Not counted" stands alone.
 */
@Composable
fun DisputedVerdict(
    dispute: TakeDispute?,
    focus: DisputeFocus?,
    onSend: () -> Unit,
) {
    val ask = (dispute?.step as? DisputeStep.Disputed)?.recording
    VerdictBar(FeedbackTone.Neutral) {
        VerdictHeader(stringResource(R.string.audio_not_counted), Modifier.disputeVerdictFocus(dispute, focus))
        when (ask) {
            RecordingAsk.Offered, RecordingAsk.Sending, RecordingAsk.Failed -> {
                Text(
                    stringResource(R.string.audio_recording_ask),
                    Modifier.padding(top = 12.dp),
                    color = MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.bodyLarge.copy(lineBreak = LineBreak.Paragraph),
                )
                BarBandFoot {
                    OutlinedButton(
                        onClick = {
                            focus?.recording?.press()
                            onSend()
                        },
                        modifier = if (focus == null) Modifier else Modifier.focusMoveTarget(focus.recording.requester),
                        busy = ask == RecordingAsk.Sending,
                    ) {
                        Text(
                            stringResource(
                                if (ask ==
                                    RecordingAsk.Failed
                                ) {
                                    R.string.audio_send_recording_again
                                } else {
                                    R.string.audio_send_recording
                                },
                            ),
                        )
                    }
                }
            }

            RecordingAsk.Sent -> {
                RecordingSent(if (focus == null) Modifier else Modifier.focusMoveTarget(focus.recording.requester).focusable())
            }

            RecordingAsk.Absent, null -> {}
        }
    }
}

/** The bar's note for the last "I said it right" that didn't take the take back: a failure to try again, or a take that counted. */
fun disputeNote(dispute: TakeDispute?): (@Composable () -> Unit)? =
    when (dispute?.notice) {
        DisputeNotice.Failed -> (
            {
                NoteLine(stringResource(R.string.audio_dispute_failed, stringResource(R.string.audio_said_it_right)), wrong = true)
            }
        )

        DisputeNotice.Counted -> ({ NoteLine(stringResource(R.string.audio_dispute_counted)) })

        null -> null
    }

@Composable
private fun RecordingSent(modifier: Modifier) {
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    val style = MaterialTheme.typography.bodyLarge
    Row(
        modifier.padding(top = 12.dp).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val size = with(LocalDensity.current) { style.fontSize.toDp() }
        Box(Modifier.size(SENT_MARK * glyphScale()), contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.ic_check), contentDescription = null, modifier = Modifier.size(size), tint = color)
        }
        Text(stringResource(R.string.audio_recording_sent), color = color, style = style)
    }
}

/** The verdict mark's size ([VerdictHeader]), which the sent line's check sits in. */
private val SENT_MARK = 20.dp
