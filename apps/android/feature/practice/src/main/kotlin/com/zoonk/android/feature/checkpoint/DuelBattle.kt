package com.zoonk.android.feature.checkpoint

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.practice.LocalRunAsideShown
import com.zoonk.android.feature.story.DuelBeat
import com.zoonk.android.feature.story.DuelRematch
import com.zoonk.android.feature.story.MeterSize
import com.zoonk.android.feature.story.ShieldPlates
import com.zoonk.android.feature.story.ShieldRings
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.characters.TricksterAct
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.shieldCracks
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictStreak
import com.zoonk.android.ui.components.VerdictWord
import com.zoonk.android.ui.components.isShortForText
import com.zoonk.api.models.Checkpoint

/**
 * Main's `useDuelCount`: his shield's [plates] (the pass mark), the misses that lose the duel ([chances]), and how many of
 * each the learner has spent so far.
 */
@Immutable
internal data class DuelCount(
    val plates: Int,
    val chances: Int,
    val broken: Int,
    val misses: Int,
    val decision: DuelDecision?,
    val streak: Int,
    val beat: DuelBeat?,
)

internal fun duelCount(
    read: CheckpointRead,
    state: DuelState,
    score: DuelScore,
): DuelCount {
    val plates = read.passMark
    val chances = (score.questions - plates + 1).coerceAtLeast(1)
    return DuelCount(
        plates = plates,
        chances = chances,
        broken = minOf(score.correct, plates),
        misses = minOf(score.answered - score.correct, chances),
        decision = score.decision,
        streak = state.streak,
        beat = state.feedback?.let { if (it.isCorrect) DuelBeat.Hit else DuelBeat.Block },
    )
}

@Composable
internal fun DuelHeader(
    count: DuelCount,
    progress: String,
    answered: Int,
    total: Int,
) {
    val ending =
        when (count.decision) {
            DuelDecision.Won -> stringResource(R.string.checkpoint_you_won)
            DuelDecision.Lost -> stringResource(R.string.checkpoint_he_won)
            null -> null
        }
    Row(
        Modifier.semantics {
            contentDescription = listOfNotNull(progress, ending).joinToString(". ")
            progressBarRangeInfo = ProgressBarRangeInfo(answered.toFloat(), 0f..total.toFloat().coerceAtLeast(1f))
        },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Trickster(Modifier.size(28.dp), face = true)
        ShieldPlates(count.broken, count.plates, Modifier.weight(1f), beat = count.beat)
        ShieldRings(count.chances, count.misses, beat = count.beat)
    }
}

@Composable
internal fun duelDecisionLine(decision: DuelDecision): String =
    stringResource(if (decision == DuelDecision.Won) R.string.checkpoint_shield_broken else R.string.checkpoint_shield_held)

/**
 * A duel's answer is a beat of the fight (main's `BattleBand`): no "Correct" or "Not quite", and never the right answer, which
 * waits for the end. Where the run's aside shows him he reacts there, and the band is its words.
 */
@Composable
internal fun DuelBand(
    isCorrect: Boolean,
    count: DuelCount,
    arrives: Boolean,
) {
    val short = isShortForText()
    val aside = LocalRunAsideShown.current
    VerdictBar(if (isCorrect) FeedbackTone.Right else FeedbackTone.Wrong) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            if (!aside) {
                TricksterArt(
                    Modifier.size(if (short) 64.dp else 128.dp).clearAndSetSemantics {},
                    reacts = arrives,
                    cracks = shieldCracks(count.broken, count.plates),
                    act = if (isCorrect) TricksterAct.Flinch else TricksterAct.Smug,
                )
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(if (short) 6.dp else 12.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    VerdictWord(stringResource(if (isCorrect) R.string.checkpoint_hit else R.string.checkpoint_blocked))
                    if (isCorrect && count.streak >= STREAK_FROM) VerdictStreak(count.streak)
                }
                if (!aside) {
                    val beat = count.beat.takeIf { arrives }
                    if (isCorrect) {
                        ShieldPlates(count.broken, count.plates, Modifier.fillMaxWidth(), MeterSize.Band, beat, spoken = false)
                    } else {
                        ShieldRings(count.chances, count.misses, size = MeterSize.Band, beat = beat, spoken = false)
                    }
                }
                DuelCountLine(isCorrect, count, short)
            }
        }
    }
}

@Composable
private fun DuelCountLine(
    isCorrect: Boolean,
    count: DuelCount,
    short: Boolean,
) {
    val decision = count.decision
    if (decision != null) {
        Text(duelDecisionLine(decision), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
        return
    }
    val left = if (isCorrect) count.plates - count.broken else count.chances - count.misses
    Readout(
        pluralStringResource(if (isCorrect) R.plurals.checkpoint_more_to_win else R.plurals.checkpoint_more_and_he_wins, left, left),
        style = if (short) MaterialTheme.typography.titleLarge else MaterialTheme.typography.headlineMedium,
    )
}

/** Main's `DuelOver`: every question is answered, or the fight is decided and he stands as it left him. */
@Composable
internal fun DuelOver(
    duel: Boolean,
    count: DuelCount,
    aside: Boolean,
) {
    val decision = count.decision
    if (!duel || decision == null) {
        Text(
            stringResource(R.string.checkpoint_every_answered),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyLarge,
        )
        return
    }
    Column(
        Modifier.fillMaxWidth().padding(vertical = 32.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        if (!aside) TricksterArt(Modifier.size(128.dp).clearAndSetSemantics {}, cracks = shieldCracks(count.broken, count.plates))
        Text(
            duelDecisionLine(decision),
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
        )
    }
}

/**
 * Each checked answer's sound, once (main's `useAnswerSound`): a duel's crack or knock, a set of questions' right or miss. A
 * verdict shown again after a rotation stays quiet.
 */
@Composable
internal fun DuelAnswerSound(
    feedback: DuelFeedback?,
    duel: Boolean,
    sounds: Sounds,
    enabled: Boolean,
) {
    val view = LocalView.current
    var played by rememberSaveable { mutableStateOf(feedback?.itemId) }
    LaunchedEffect(sounds, duel) {
        sounds.preload(
            if (duel) listOf(SoundCue.Crack, SoundCue.Knock, SoundCue.Shatter, SoundCue.Encore) else listOf(SoundCue.Right, SoundCue.Miss),
        )
    }
    LaunchedEffect(feedback?.itemId) {
        val shown = feedback ?: return@LaunchedEffect
        if (played == shown.itemId) return@LaunchedEffect
        played = shown.itemId
        val cue =
            when {
                duel -> if (shown.isCorrect) SoundCue.Crack else SoundCue.Knock
                else -> if (shown.isCorrect) SoundCue.Right else SoundCue.Miss
            }
        sounds.play(cue, view, silent = !enabled)
    }
}

@Composable
internal fun duelRematch(duel: Duel): DuelRematch? {
    val checkpoint = duel.read.checkpoint
    val weekly = checkpoint.kind == Checkpoint.Kind.WEEKLY
    val lessons = duel.state.reinforcementLessons
    // One just lost has no saved answer yet: the week's fight comes back the same week, a phase's the next day.
    val retry =
        when {
            duel.state.completion != null -> if (weekly) Checkpoint.Retry.OPEN else Checkpoint.Retry.TOMORROW
            else -> checkpoint.retry
        }

    @Composable
    fun after(
        plain: Int,
        withLessons: Int,
    ) = if (lessons == 0) stringResource(plain) else pluralStringResource(withLessons, lessons, lessons)

    return when (retry) {
        Checkpoint.Retry.PASSED -> {
            DuelRematch(true, stringResource(R.string.checkpoint_rematch_won))
        }

        Checkpoint.Retry.TOMORROW -> {
            DuelRematch(false, after(R.string.checkpoint_rematch_tomorrow, R.plurals.checkpoint_rematch_tomorrow_after))
        }

        Checkpoint.Retry.OPEN -> {
            DuelRematch(
                false,
                if (weekly) {
                    after(R.string.checkpoint_rematch_week, R.plurals.checkpoint_rematch_week_after)
                } else {
                    after(R.string.checkpoint_rematch_next, R.plurals.checkpoint_rematch_next_after)
                },
            )
        }

        else -> {
            null
        }
    }
}

private const val STREAK_FROM = 2
