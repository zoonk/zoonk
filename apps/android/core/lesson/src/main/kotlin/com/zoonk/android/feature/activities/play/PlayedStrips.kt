package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import com.zoonk.android.R
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber

/**
 * The learner's own set as it was played, a block for each sound: filled when it was heard, open when it wasn't. [work] is null
 * for a set played on another device.
 */
@Composable
fun PlayedStrips(
    set: PlaySet,
    work: PlayWork?,
    modifier: Modifier = Modifier,
) {
    val played = set.parts.mapIndexed { index, part -> part to work?.marks?.get(index).orEmpty() }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        byTune(played).forEach { parts ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                parts
                    .first()
                    .first.title
                    ?.let { Text(it, style = MaterialTheme.typography.titleMedium) }
                parts.forEach { (part, marks) -> PlayedPart(part, marks) }
            }
        }
    }
}

/** Parts of one tune played one after another share its name. */
private fun byTune(parts: List<Pair<PlayPart, List<PlayMark>>>): List<List<Pair<PlayPart, List<PlayMark>>>> =
    parts.fold(emptyList()) { groups, played ->
        val last = groups.lastOrNull()
        val title = played.first.title
        if (last != null && title != null && last.first().first.title == title) {
            groups.dropLast(1).plusElement(last + played)
        } else {
            groups.plusElement(listOf(played))
        }
    }

/** A line for each time the part is played; one sound played again stays on its line. */
@Composable
private fun PlayedPart(
    part: PlayPart,
    marks: List<PlayMark>,
) {
    val locale = currentLocale()
    val heard = formatNumber(marks.count { it == PlayMark.Heard }.toDouble(), locale)
    val played = formatNumber(part.sequence.count { it is PlayStep.Sounded }.toDouble(), locale)
    val said = stringResource(R.string.activities_play_heard, heard, played)

    // Play along listens to nothing, and a set opened again elsewhere no longer knows each note.
    val wasListenedTo = marks.any { it != PlayMark.Along && it != PlayMark.Rest }
    val perLine = if (part.steps.size == 1) part.sequence.size else part.steps.size

    Column(
        Modifier.clearAndSetSemantics { if (wasListenedTo) contentDescription = said },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        part.sequence.chunked(perLine).forEachIndexed { line, steps -> PlayedLine(steps, marks.drop(line * perLine)) }
    }
}

/** Each block is as wide as its note is long. */
@Composable
private fun PlayedLine(
    steps: List<PlayStep>,
    marks: List<PlayMark>,
) = BoxWithConstraints {
    val heard = MeterPart.Fill.Solid(MaterialTheme.colorScheme.tertiary)
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val open = MeterPart.Fill.Outline(quiet.copy(alpha = 0.6f))
    val along = MeterPart.Fill.Solid(quiet.copy(alpha = 0.35f))

    MeterParts(
        steps.mapIndexed { index, step ->
            val fill =
                when (marks.getOrNull(index)) {
                    PlayMark.Heard -> heard
                    PlayMark.Helped, PlayMark.Missed -> open
                    PlayMark.Along, PlayMark.Rest, null -> along
                }
            MeterPart(if (step is PlayStep.Rest) MeterPart.Fill.Space else fill, weight = step.beats.toFloat())
        },
        height = 20.dp,
        gap = min(3.dp, maxWidth * GAPS_SHARE / steps.size),
        radius = 3.dp,
    )
}

/** Gaps take at most this share of a line, so a long tune's quick notes keep their width. */
private const val GAPS_SHARE = 0.15f
