package com.zoonk.android.feature.story

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.shieldCracks
import com.zoonk.android.ui.components.AnswerMark
import com.zoonk.android.ui.components.AnswerMarks
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageReadout
import com.zoonk.android.ui.components.StageReadouts
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk

/** [onOpen] fights again; null once the rematch was won. */
@Immutable
class DuelRematch(
    val title: String,
    val onOpen: (() -> Unit)? = null,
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

    StageTitle(
        when {
            beat.won -> stringResource(R.string.checkpoint_beat)
            beat.correct > 0 -> pluralStringResource(R.plurals.checkpoint_lost_right, beat.correct, beat.correct)
            else -> stringResource(R.string.checkpoint_not_this_time)
        },
    )

    // A loss draws only what was earned: the right answers are its title, and what it takes to win one plain line.
    if (!beat.won) StageText(pluralStringResource(R.plurals.checkpoint_right_to_win, beat.passMark, beat.passMark))

    val readouts = listOf(beat.brainPower > 0, beat.won, beat.badge, rematch != null).count { it }
    if (readouts > 0) {
        StageReadouts(readouts) {
            if (beat.brainPower > 0) StageBrainPower(beat.brainPower)
            if (beat.won) {
                StageReadout(pluralStringResource(R.plurals.checkpoint_right_of, beat.correct, beat.correct, beat.answered)) {
                    // Right ones first, since a duel has no order to show.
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
            }
            if (beat.badge) {
                StageReadout(stringResource(R.string.checkpoint_badge)) {
                    Box(
                        Modifier.size(44.dp).background(MaterialTheme.zoonk.warning.copy(alpha = BADGE_ALPHA), CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        StageIcon(R.drawable.ic_search_check, MaterialTheme.zoonk.warningText)
                    }
                }
            }
            rematch?.let { Rematch(it) }
        }
    }
}

@Composable
private fun Rematch(rematch: DuelRematch) {
    val fight = rematch.onOpen
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (fight != null) {
            OutlinedButton(onClick = fight, size = ButtonSize.Small, leadingIcon = { ButtonIcon(R.drawable.ic_replay) }) {
                Text(rematch.title)
            }
        } else {
            StageIcon(R.drawable.ic_check, MaterialTheme.colorScheme.onSurfaceVariant, 16.dp)
            Text(rematch.title, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

private const val BADGE_ALPHA = 0.25f

@Composable
private fun StageIcon(
    @DrawableRes icon: Int,
    tint: androidx.compose.ui.graphics.Color,
    size: Dp = 20.dp,
) {
    Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(size), tint = tint)
}
