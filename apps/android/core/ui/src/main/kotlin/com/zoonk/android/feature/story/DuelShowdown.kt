package com.zoonk.android.feature.story

import androidx.annotation.DrawableRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.shieldCracks
import com.zoonk.android.ui.components.AnswerMark
import com.zoonk.android.ui.components.AnswerMarks
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageReadout
import com.zoonk.android.ui.components.StageReadouts
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.stageFigure
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.components.stageIsWide
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkMotion

@Immutable
data class DuelRematch(
    val passed: Boolean,
    val title: String,
)

@Composable
internal fun ColumnScope.DuelShowdown(
    beat: StoryBeat.DuelOutcome,
    buddy: MomentBuddy,
    arrives: Boolean,
    rematch: DuelRematch? = null,
) {
    val short = stageIsShort()
    StageObject {
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (beat.won) {
                BuddyActor(
                    buddy.look,
                    Modifier.size(if (short) 56.dp else 96.dp),
                    expression = BuddyExpression.Happy,
                    reaction = ActReaction(BuddyAct.Cheer, ZoonkMotion.BEAT_MILLIS * 2).takeIf { arrives },
                )
            }
            TricksterArt(
                Modifier.size(if (short) 104.dp else 160.dp).clearAndSetSemantics {},
                beaten = beat.won,
                won = !beat.won,
                reacts = arrives,
                cracks = if (beat.won) 2 else shieldCracks(beat.correct, beat.passMark),
            )
        }
    }

    StageTitle(stringResource(if (beat.won) R.string.checkpoint_beat else R.string.checkpoint_not_this_time))

    StageReadouts(listOf(beat.brainPower > 0, true, beat.badge, rematch != null).count { it }) {
        if (beat.brainPower > 0) StageBrainPower(beat.brainPower)
        StageReadout(
            if (beat.won) {
                pluralStringResource(R.plurals.checkpoint_right_of, beat.correct, beat.correct, beat.answered)
            } else {
                val misses = beat.answered - beat.correct
                stringResource(
                    R.string.checkpoint_lost_answers,
                    pluralStringResource(R.plurals.checkpoint_lost_right, beat.correct, beat.correct),
                    pluralStringResource(R.plurals.checkpoint_lost_misses, misses, misses),
                )
            },
        ) {
            // A finished task's marks, right ones first: a duel has no order to show.
            AnswerMarks(
                List(beat.answered) {
                    if (it <
                        beat.correct
                    ) {
                        AnswerMark.Right
                    } else {
                        AnswerMark.Wrong
                    }
                },
                delayMillis = ZoonkMotion.BEAT_MILLIS,
            )
        }
        if (beat.badge) ChallengeWins(beat.wins, arrives)
        rematch?.let { rematch ->
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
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

/**
 * Main's `ChallengeWins`: the Challenge wins medal at the tier this win reached, with the count it reached.
 * A win that reaches a new rim lands it as this readout's beat.
 */
@Composable
private fun ChallengeWins(
    wins: Long?,
    arrives: Boolean,
) {
    val tier = MedalTier.reachedBy(wins ?: 1) ?: MedalTier.Bronze
    val lands = arrives && wins != null && MedalTier.entries.any { it.at > 1 && it.at == wins }
    val settle = remember { Animatable(if (lands) SETTLE_FROM else 1f) }
    LaunchedEffect(Unit) { if (lands) settle.animateTo(1f, tween(SETTLE_MILLIS, ZoonkMotion.BEAT_MILLIS * 2, ZoonkMotion.EaseSpring)) }

    StageReadout(stringResource(R.string.collection_challenge_wins)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            ChallengeMedal(
                tier,
                Modifier
                    .size(if (stageIsWide()) 56.dp else 44.dp)
                    .graphicsLayer {
                        scaleX = settle.value
                        scaleY = settle.value
                    },
            )
            wins?.let { Text(formatNumber(it.toDouble(), currentLocale()), style = stageFigure()) }
        }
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
