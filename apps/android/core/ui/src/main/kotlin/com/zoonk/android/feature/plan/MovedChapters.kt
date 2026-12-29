package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.FirstLineIcon
import com.zoonk.android.ui.components.markSize
import com.zoonk.api.models.PathChaptersMoved

private enum class ChapterMove(
    val icon: Int,
    val spoken: Int,
) {
    Next(R.drawable.ic_arrow_upward, R.string.plan_chapter_next),
    Waiting(R.drawable.ic_arrow_downward, R.string.plan_chapter_later),
    Out(R.drawable.ic_do_not_disturb_on, R.string.plan_chapter_out),
}

/** Main's `MovedChapters`: the chapters a change moves, in the order they'll come: what's next, what waits, what leaves. */
@Composable
internal fun MovedChapters(chapters: PathChaptersMoved) {
    val groups =
        listOf(ChapterMove.Next to chapters.next, ChapterMove.Waiting to chapters.waiting, ChapterMove.Out to chapters.out)
            .filter { (_, titles) -> titles.isNotEmpty() }

    Column {
        groups.forEachIndexed { group, (move, titles) ->
            titles.take(CHAPTERS_NAMED).forEachIndexed { index, title ->
                if (group + index > 0) HorizontalDivider()
                ChapterRow(move, title)
            }
            val more = titles.size - CHAPTERS_NAMED
            if (more > 0) {
                HorizontalDivider()
                MoreChapters(more)
            }
        }
    }
}

@Composable
private fun ChapterRow(
    move: ChapterMove,
    title: String,
) {
    val isNext = move == ChapterMove.Next
    val color = if (isNext) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        FirstLineIcon(
            move.icon,
            MaterialTheme.typography.bodyMedium,
            markSize(),
            contentDescription = stringResource(move.spoken),
            tint = color,
        )
        Text(
            title,
            Modifier.weight(1f).alignByBaseline(),
            color = color,
            fontWeight = if (isNext) FontWeight.Medium else null,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun MoreChapters(count: Int) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Spacer(Modifier.width(markSize()))
        Text(
            pluralStringResource(R.plurals.plan_more_chapters, count, count),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** A level brought back whole moves twenty chapters; the first few say which way it goes. */
private const val CHAPTERS_NAMED = 3
