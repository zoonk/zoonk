package com.zoonk.android.feature.checkpoint

import androidx.annotation.DrawableRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.ceremonies.MomentBuddy
import com.zoonk.android.feature.practice.LocalRunAsideShown
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.characters.TricksterAct
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.shieldCracks
import com.zoonk.android.ui.components.BrainPowerCount
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictStreak
import com.zoonk.android.ui.components.VerdictWord
import com.zoonk.android.ui.components.isShortForText
import com.zoonk.android.ui.components.markColor
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.api.models.Checkpoint

/** What the answer just checked did to the duel: its one beat plays where it landed. */
internal enum class DuelBeat { Hit, Block }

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

/** Where a meter is drawn: large in the verdict's band, small in the header. */
internal enum class MeterSize { Band, Header }

@Composable
private fun MeterSize.plate(): Dp =
    when (this) {
        MeterSize.Band -> if (isShortForText()) 12.dp else 20.dp
        MeterSize.Header -> 8.dp
    }

/**
 * His shield as plates (main's `TricksterShieldPlates`): one breaks for each right answer, and a [beat] that hit slams the
 * newest one in. A second drawing of the same count says nothing ([spoken]).
 */
@Composable
internal fun ShieldPlates(
    broken: Int,
    segments: Int,
    modifier: Modifier = Modifier,
    size: MeterSize = MeterSize.Header,
    beat: DuelBeat? = null,
    spoken: Boolean = true,
) {
    val cracked = minOf(broken, segments)
    val shield = stringResource(R.string.checkpoint_shield)
    val value = pluralStringResource(R.plurals.checkpoint_shield_value, segments, cracked, segments)
    val said =
        if (spoken) {
            Modifier.semantics {
                contentDescription = "$shield, $value"
                progressBarRangeInfo = ProgressBarRangeInfo(cracked.toFloat(), 0f..segments.toFloat())
            }
        } else {
            Modifier.clearAndSetSemantics {}
        }
    val shape = RoundedCornerShape(if (size == MeterSize.Band) 4.dp else 2.dp)
    val gap = if (size == MeterSize.Band) 4.dp else 3.dp

    Row(modifier.height(size.plate()).then(said), horizontalArrangement = Arrangement.spacedBy(gap)) {
        repeat(segments) { index ->
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxSize()
                    .clip(shape)
                    .background(MaterialTheme.colorScheme.surfaceContainerHighest),
            ) {
                if (index < cracked) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            .lands(beat == DuelBeat.Hit && index == cracked - 1, from = SLAM_FROM)
                            .background(FeedbackTone.Right.markColor(), shape),
                    )
                }
            }
        }
    }
}

/**
 * The misses that lose the duel, as rings (main's `TricksterShieldRings`): one fills for each miss, a [beat] that was blocked
 * lands the newest, and the duel is his when the last one fills.
 */
@Composable
internal fun ShieldRings(
    chances: Int,
    misses: Int,
    modifier: Modifier = Modifier,
    size: MeterSize = MeterSize.Header,
    beat: DuelBeat? = null,
    spoken: Boolean = true,
) {
    val spent = minOf(misses, chances)
    val name = stringResource(R.string.checkpoint_misses)
    val value = pluralStringResource(R.plurals.checkpoint_misses_value, spent, spent, chances)
    val said =
        if (spoken) {
            Modifier.semantics {
                contentDescription = "$name, $value"
                progressBarRangeInfo = ProgressBarRangeInfo(spent.toFloat(), 0f..chances.toFloat())
            }
        } else {
            Modifier.clearAndSetSemantics {}
        }
    val ring = size.plate()
    val line = if (size == MeterSize.Band) 2.dp else 1.5.dp

    Row(modifier.then(said), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        repeat(chances) { index ->
            Box(Modifier.size(ring).border(line, MaterialTheme.colorScheme.onSurface.copy(alpha = RING_ALPHA), CircleShape)) {
                if (index < spent) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            .lands(beat == DuelBeat.Block && index == spent - 1, from = 0f)
                            .background(FeedbackTone.Wrong.markColor(), CircleShape),
                    )
                }
            }
        }
    }
}

/** A plate that slams in from above its size, a ring that lands from nothing; anything else is drawn still. */
@Composable
private fun Modifier.lands(
    plays: Boolean,
    from: Float,
): Modifier {
    val scale = remember { Animatable(if (plays) from else 1f) }
    LaunchedEffect(Unit) { if (plays) scale.animateTo(1f, tween(LAND_MILLIS, easing = ZoonkMotion.EaseOut)) }
    return graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

/**
 * A duel's header (main's `TricksterShield`): his face, his shield as plates, and the misses the learner can afford as rings.
 * A screen reader hears where the learner is ([progress]), the two meters, and who won in words.
 */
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

/** The ending's sound, once, for the learner who just finished; a result opened again is silent. */
@Composable
internal fun DuelEndingSound(
    live: Boolean,
    won: Boolean,
    sounds: Sounds,
    enabled: Boolean,
) {
    val view = LocalView.current
    var played by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(live) {
        if (!live || played) return@LaunchedEffect
        played = true
        sounds.play(if (won) SoundCue.Shatter else SoundCue.Encore, view, silent = !enabled)
    }
}

/** When a lost duel can be fought again (main's `useRematch`). */
@Immutable
internal data class DuelRematch(
    val passed: Boolean,
    val title: String,
)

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

/** What a duel's ending shows (main's `DuelShowdownFacts`). */
@Immutable
internal data class DuelShowdownFacts(
    val won: Boolean,
    val correct: Int,
    val answered: Int,
    val passMark: Int,
    val brainPower: Long,
    val badge: Boolean,
    val rematch: DuelRematch?,
)

/**
 * A duel ends on the Trickster's own screen (main's `DuelShowdown`): on a win the learner's buddy cheers beside him as his
 * shield breaks; on a loss he gloats behind it. It plays once, for the press that opened it ([arrives]).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DuelShowdown(
    facts: DuelShowdownFacts,
    buddy: MomentBuddy,
    arrives: Boolean,
) {
    val short = isShortForText()
    Column(
        Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (facts.won) {
                BuddyActor(
                    buddy.look,
                    Modifier.size(if (short) 56.dp else 96.dp),
                    expression = BuddyExpression.Happy,
                    reaction = ActReaction(BuddyAct.Cheer, ZoonkMotion.BEAT_MILLIS * 2).takeIf { arrives },
                )
            }
            TricksterArt(
                Modifier.size(if (short) 104.dp else 160.dp).clearAndSetSemantics {},
                beaten = facts.won,
                won = !facts.won,
                reacts = arrives,
                cracks = if (facts.won) 2 else shieldCracks(facts.correct, facts.passMark),
            )
        }

        Text(
            stringResource(if (facts.won) R.string.checkpoint_beat else R.string.checkpoint_not_this_time),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineSmall,
            textAlign = TextAlign.Center,
        )

        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(32.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            if (facts.brainPower > 0) StageReadout(stringResource(R.string.missions_brain_power)) { BrainPowerCount(facts.brainPower) }
            StageReadout(
                if (facts.won) {
                    pluralStringResource(R.plurals.checkpoint_right_of, facts.correct, facts.correct, facts.answered)
                } else {
                    pluralStringResource(R.plurals.checkpoint_to_win_of, facts.correct, facts.correct, facts.passMark)
                },
            ) {
                ShieldPlates(
                    if (facts.won) facts.passMark else facts.correct,
                    facts.passMark,
                    Modifier.width(if (facts.brainPower > 0 && facts.badge) 96.dp else 144.dp),
                    MeterSize.Band,
                    spoken = false,
                )
            }
            if (facts.badge) {
                StageReadout(stringResource(R.string.checkpoint_badge)) {
                    Box(
                        Modifier.size(44.dp).background(MaterialTheme.colorScheme.tertiaryContainer, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        StageIcon(R.drawable.ic_search_check, MaterialTheme.colorScheme.onTertiaryContainer)
                    }
                }
            }
        }

        facts.rematch?.let { rematch ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                StageIcon(
                    if (rematch.passed) R.drawable.ic_check else R.drawable.ic_replay,
                    MaterialTheme.colorScheme.onSurfaceVariant,
                    16.dp,
                )
                Text(rematch.title, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

/** A readout on the duel's ending: what it shows, its words under it. */
@Composable
private fun StageReadout(
    label: String,
    content: @Composable () -> Unit,
) {
    Column(
        Modifier.semantics(mergeDescendants = true) {},
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        content()
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun StageIcon(
    @DrawableRes icon: Int,
    tint: androidx.compose.ui.graphics.Color,
    size: Dp = 20.dp,
) {
    Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(size), tint = tint)
}

private const val STREAK_FROM = 2
private const val SLAM_FROM = 2.4f
private const val LAND_MILLIS = 320
private const val RING_ALPHA = 0.2f
