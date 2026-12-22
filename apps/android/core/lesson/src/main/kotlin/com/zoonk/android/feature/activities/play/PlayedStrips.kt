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
import com.zoonk.api.models.PlayMark
import com.zoonk.api.models.PlayedSet

private class Played(
    val part: PlayPart,
    val marks: List<PlayMark>,
)

/** The learner's own set as it was played, a block for each sound: filled when it was heard, open when it wasn't. */
@Composable
fun PlayedStrips(
    set: PlaySet,
    played: PlayedSet,
    modifier: Modifier = Modifier,
) {
    val parts =
        set.parts.map { part ->
            Played(
                part,
                played.parts
                    .find { it.key == part.key }
                    ?.marks
                    .orEmpty(),
            )
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        byTune(parts).forEach { group ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                group
                    .first()
                    .part.title
                    ?.let { Text(it, style = MaterialTheme.typography.titleMedium) }
                group.forEach { PlayedPart(it) }
            }
        }
    }
}

/** Parts of one tune played one after another share its name. */
private fun byTune(parts: List<Played>): List<List<Played>> =
    parts.fold(emptyList()) { groups, played ->
        val last = groups.lastOrNull()
        val title = played.part.title
        if (last != null && title != null && last.first().part.title == title) {
            groups.dropLast(1).plusElement(last + played)
        } else {
            groups.plusElement(listOf(played))
        }
    }

/** A line for each time the part is played; one sound played again stays on its line. */
@Composable
private fun PlayedPart(played: Played) {
    val marks = played.marks
    val beats = played.part.steps.map { it.beats.toFloat() }
    val locale = currentLocale()
    val heard = formatNumber(marks.count { it == PlayMark.HEARD }.toDouble(), locale)
    val sounds = formatNumber(marks.count { it != PlayMark.REST }.toDouble(), locale)
    val said = stringResource(R.string.activities_play_heard, heard, sounds)

    // Play along listens to nothing.
    val wasListenedTo = marks.any { it != PlayMark.ALONG && it != PlayMark.REST }

    Column(
        Modifier.clearAndSetSemantics { if (wasListenedTo) contentDescription = said },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        marks.chunked(if (beats.size == 1) marks.size.coerceAtLeast(1) else beats.size).forEach { PlayedLine(it, beats) }
    }
}

/** Each block is as wide as its note is long. */
@Composable
private fun PlayedLine(
    marks: List<PlayMark>,
    beats: List<Float>,
) = BoxWithConstraints {
    val heard = MeterPart.Fill.Solid(MaterialTheme.colorScheme.tertiary)
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val open = MeterPart.Fill.Outline(quiet.copy(alpha = 0.6f))
    val along = MeterPart.Fill.Solid(quiet.copy(alpha = 0.35f))

    MeterParts(
        marks.mapIndexed { index, mark ->
            val fill =
                when (mark) {
                    PlayMark.HEARD -> heard
                    PlayMark.HELPED, PlayMark.MISSED -> open
                    PlayMark.ALONG -> along
                    PlayMark.REST, PlayMark.UNKNOWN_DEFAULT_OPEN_API -> MeterPart.Fill.Space
                }
            MeterPart(fill, weight = beats[index % beats.size])
        },
        height = 20.dp,
        gap = min(3.dp, maxWidth * GAPS_SHARE / marks.size),
        radius = 3.dp,
    )
}

/** Gaps take at most this share of a line, so a long tune's quick notes keep their width. */
private const val GAPS_SHARE = 0.15f
