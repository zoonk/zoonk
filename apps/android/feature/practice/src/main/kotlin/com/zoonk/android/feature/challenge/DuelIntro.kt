package com.zoonk.android.feature.challenge

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.story.MeterSize
import com.zoonk.android.feature.story.ShieldPlates
import com.zoonk.android.feature.story.ShieldRings
import com.zoonk.android.ui.characters.TricksterAct
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.shieldCracks
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.isShortForText
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.Challenge

/** Main's `isTricksterDuel` for an intro: a phase's fight or the week's, never a mock exam or a call. */
internal val Challenge.isDuel: Boolean
    get() = !mock && call == null && (kind != Challenge.Kind.WEEKLY || weeklyActivity == Challenge.WeeklyActivity.TRICKSTER)

/**
 * Main's `DuelIntro`: a weekly bout and a phase's fight are one screen, told apart by the plates and the prize. He stands as
 * the last fight left him, and his theme plays once ([onTheme]) for a fight the learner can start.
 */
@Composable
internal fun DuelIntro(
    challenge: Challenge,
    onTheme: () -> Unit,
) {
    val won = challenge.status == Challenge.Status.DONE
    val startable = challenge.status == Challenge.Status.READY && challenge.waitReason == null
    var themed by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(startable) {
        if (startable && !themed) {
            themed = true
            onTheme()
        }
    }

    Column(
        Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Him(challenge)
        if (challenge.rematch && !won) Eyebrow(stringResource(R.string.session_block_rematch))
        Text(
            stringResource(if (won) R.string.checkpoint_beat else R.string.challenge_beat_trickster),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineSmall,
            textAlign = TextAlign.Center,
        )
        Column(
            Modifier.padding(top = if (isShortForText()) 4.dp else 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (isShortForText()) 12.dp else 24.dp),
        ) {
            Shield(challenge, won)
            Prize(challenge, won)
        }
    }
}

@Composable
private fun Him(challenge: Challenge) {
    val size = Modifier.size(if (isShortForText()) 104.dp else 160.dp).clearAndSetSemantics {}
    val passMark = challenge.passMark?.toInt()
    val result = challenge.result
    when {
        challenge.status == Challenge.Status.DONE -> {
            TricksterArt(size, beaten = true, cracks = 2)
        }

        challenge.status == Challenge.Status.TRIED && result != null && passMark != null -> {
            TricksterArt(size, won = true, cracks = shieldCracks(result.correct.toInt(), passMark))
        }

        else -> {
            TricksterArt(size, reacts = true, act = TricksterAct.Sly)
        }
    }
}

/**
 * His shield's plates (the right answers that win) beside the misses that let him win, as the duel's header draws them,
 * with what a won fight scored or what each row counts: the right answers that win and the misses that lose, never the
 * question total.
 */
@Composable
private fun Shield(
    challenge: Challenge,
    won: Boolean,
) {
    val passMark = challenge.passMark?.toInt()?.takeIf { it > 0 } ?: return
    val questions = challenge.questions?.toInt()?.takeIf { it > 0 } ?: return
    val result = challenge.result
    val landed =
        when {
            won -> passMark
            challenge.status == Challenge.Status.TRIED -> result?.correct?.toInt() ?: 0
            else -> 0
        }
    val chances = questions - passMark + 1
    val missed = result?.let { minOf((it.total - it.correct).toInt(), chances) } ?: 0

    Column(Modifier.widthIn(max = 288.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            ShieldPlates(landed, passMark, Modifier.weight(1f), MeterSize.Band, spoken = landed > 0)
            ShieldRings(chances, missed, size = MeterSize.Band, spoken = missed > 0)
        }
        Text(
            when {
                won && result != null -> {
                    val correct = result.correct.toInt()
                    pluralStringResource(R.plurals.checkpoint_right_of, correct, correct, result.total.toInt())
                }

                else -> {
                    val recordings = challenge.recordings != null && challenge.recordings != 0L
                    stringResource(
                        if (recordings) R.string.challenge_win_line_recordings else R.string.challenge_win_line,
                        pluralStringResource(R.plurals.challenge_win_line_right, passMark, passMark),
                        pluralStringResource(R.plurals.challenge_win_line_misses, chances, chances),
                    )
                }
            },
            Modifier.fillMaxWidth(),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** The Brain Power a fight still to win gives, large in its color. */
@Composable
private fun Prize(
    challenge: Challenge,
    won: Boolean,
) {
    val points = challenge.reward.brainPower
    if (won || points <= 0) return
    val shown = stringResource(R.string.checkpoint_prize, formatNumber(points.toDouble(), currentLocale()))
    val said = stringResource(R.string.challenge_prize, formatNumber(points.toDouble(), currentLocale()))
    Row(
        Modifier.semantics(mergeDescendants = true) { contentDescription = said },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(R.drawable.ic_psychology),
            contentDescription = null,
            modifier = Modifier.size(24.dp),
            tint = MaterialTheme.zoonk.brainText,
        )
        Text(shown, color = MaterialTheme.zoonk.brainText, style = MaterialTheme.typography.headlineSmall)
    }
}
