package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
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

/**
 * The learner's own set as it was played, a block for each sound: filled when it was heard, open and named when it wasn't. A
 * set nobody listened to is gray.
 */
@Composable
fun PlayedStrips(
    set: PlaySet,
    played: PlayedSet,
    modifier: Modifier = Modifier,
) {
    val words = rememberPlayWords(set)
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
                group.forEach { PlayedPart(it, played.listened, words) }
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
private fun PlayedPart(
    played: Played,
    listened: Boolean,
    words: PlayWords,
) {
    val marks = played.marks
    val steps = played.part.steps
    val locale = currentLocale()
    val heard = formatNumber(marks.count { it == PlayMark.HEARD }.toDouble(), locale)
    val sounds = formatNumber(marks.count { it != PlayMark.REST }.toDouble(), locale)
    val said = stringResource(R.string.activities_play_heard, heard, sounds)

    Column(
        Modifier.clearAndSetSemantics { if (listened) contentDescription = said },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        marks.chunked(if (steps.size == 1) marks.size.coerceAtLeast(1) else steps.size).forEach { PlayedLine(it, steps, listened, words) }
    }
}

/** Each block is as wide as its note is long. Whoever got through a note the app listened for, it was heard or it wasn't. */
@Composable
private fun PlayedLine(
    marks: List<PlayMark>,
    steps: List<PlayStep>,
    listened: Boolean,
    words: PlayWords,
) = BoxWithConstraints {
    val heard = MeterPart.Fill.Solid(MaterialTheme.colorScheme.tertiary)
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val unheard = if (listened) MeterPart.Fill.Outline(quiet) else MeterPart.Fill.Solid(quiet.copy(alpha = 0.35f))
    val parts =
        marks.mapIndexed { index, mark ->
            val fill =
                when (mark) {
                    PlayMark.HEARD -> heard
                    PlayMark.HELPED, PlayMark.MISSED, PlayMark.ALONG -> unheard
                    PlayMark.REST, PlayMark.UNKNOWN_DEFAULT_OPEN_API -> MeterPart.Fill.Space
                }
            MeterPart(fill, weight = steps[index % steps.size].beats.toFloat())
        }

    MeterParts(
        parts,
        height = with(LocalDensity.current) { LINE.toDp() },
        gap = min(3.dp, maxWidth * GAPS_SHARE / marks.size),
        radius = 3.dp,
    ) { index -> BlockName(if (parts[index].fill is MeterPart.Fill.Outline) words.name(steps[index % steps.size]) else "") }
}

/** What wasn't heard says its name, where its block has the room. */
@Composable
private fun BlockName(name: String) =
    BoxWithConstraints(contentAlignment = Alignment.Center) {
        val needed =
            when (name.length) {
                1 -> 18.sp
                2 -> 26.sp
                in 3..LONG_NAME -> 44.sp
                else -> 64.sp
            }

        if (maxWidth >= with(LocalDensity.current) { needed.toDp() }) {
            Text(
                name,
                style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold),
                maxLines = 1,
                softWrap = false,
            )
        }
    }

/** Gaps take at most this share of a line, so a long tune's quick notes keep their width. */
private const val GAPS_SHARE = 0.15f
private const val LONG_NAME = 4
private val LINE = 28.sp
