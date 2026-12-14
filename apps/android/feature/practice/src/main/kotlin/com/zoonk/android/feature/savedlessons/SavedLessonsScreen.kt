package com.zoonk.android.feature.savedlessons

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.isSaved
import com.zoonk.android.data.saveSections
import com.zoonk.android.data.value
import com.zoonk.android.feature.completedlessons.CompletedLessonsQuery
import com.zoonk.android.feature.completedlessons.CompletedLessonsStore
import com.zoonk.android.feature.saves.UnavailableSaveRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * Main's Saved tab: one flat list, newest save first, each lesson's chapter under its title and its bookmark at
 * its end, the first [SHOWN_FIRST] until Show more; then the saves that can no longer open, each with Remove. A
 * lesson removed here keeps its row, its bookmark outlined, until the learner leaves, so a tap saves it again.
 */
@Composable
internal fun SavedLessons(
    goalId: UUID,
    store: SavedLessonsStore,
    completed: CompletedLessonsStore,
    saves: LessonSavesViewModel,
    header: @Composable () -> Unit,
    onOpen: (UUID) -> Unit,
) {
    val resource = store.list[goalId]
    val state by resource.collectShown()
    val states by saves.states.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var showAll by rememberSaveable(goalId) { mutableStateOf(false) }
    val served = state.value?.lessons

    if (served == null) {
        if (state is LoadState.Failed) LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }) else PageLoading()
        return
    }

    val (opens, gone) = saves.shown(served, states).saveSections({ it.available }) { states.isSaved(it.lessonId, true) }
    val shown = if (showAll) opens else opens.take(SHOWN_FIRST)

    BeforeFold { beforeFold ->
        LazyColumn(beforeFold.widthIn(max = DETAIL_PAGE_WIDTH).fillMaxSize(), contentPadding = pagePadding()) {
            val empty = opens.isEmpty() && gone.isEmpty()
            item(key = "title", contentType = "title") {
                Box(Modifier.padding(bottom = 16.dp)) { header() }
            }

            if (empty) {
                item(key = "empty", contentType = "empty") { NothingSaved(completed, goalId) }
            }

            itemsIndexed(shown, key = { _, lesson -> lesson.lessonId }, contentType = { _, _ -> "lesson" }) { index, lesson ->
                val saved = states.isSaved(lesson.lessonId, true)
                Divided(index > 0) {
                    LessonListRow(
                        title = lesson.title,
                        detail = lesson.chapterTitle,
                        saved = saved,
                        onToggle = { saves.set(lesson.lessonId, !saved) },
                        onOpen = { onOpen(lesson.lessonId) },
                    )
                }
            }

            if (shown.size < opens.size) {
                item(key = "more", contentType = "more") {
                    Divided(true) {
                        ListRow(
                            headline = { Text(stringResource(R.string.savedlessons_show_more)) },
                            onClick = { showAll = true },
                            chevron = false,
                        )
                    }
                }
            }

            if (gone.isNotEmpty()) {
                item(key = "gone", contentType = "section") {
                    SectionHeader(stringResource(R.string.savedlessons_no_longer_available), Modifier.padding(top = 24.dp, bottom = 8.dp))
                }
                itemsIndexed(gone, key = { _, lesson -> "gone-${lesson.lessonId}" }, contentType = { _, _ -> "gone" }) { index, lesson ->
                    Divided(index > 0) {
                        UnavailableSaveRow(
                            title = lesson.title,
                            detail = lesson.chapterTitle,
                            remove = stringResource(R.string.savedlessons_remove),
                            spoken = stringResource(R.string.savedlessons_remove_spoken, lesson.title),
                            onRemove = { saves.set(lesson.lessonId, false) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun LessonListRow(
    title: String,
    detail: String?,
    saved: Boolean,
    onToggle: () -> Unit,
    onOpen: () -> Unit,
    leading: (@Composable () -> Unit)? = null,
    available: Boolean = true,
) {
    if (!available) {
        ListRow(
            headline = { Text(title) },
            supporting = listRowDescription(detail),
            leading = leading,
            trailing = { LessonRowBookmarkSpace() },
        )
        return
    }
    LessonSaveRow(saved, onToggle) { longPressLabel, onLongPress ->
        ListRow(
            headline = { Text(title) },
            supporting = listRowDescription(detail),
            leading = leading,
            onClick = onOpen,
            onLongClickLabel = longPressLabel,
            onLongClick = onLongPress,
            trailing = { LessonRowBookmark(title, saved, onToggle) },
        )
    }
}

/** Main's `NothingSaved`: the one thing to do, over where saving happens, drawn. */
@Composable
private fun NothingSaved(
    store: CompletedLessonsStore,
    goalId: UUID,
) {
    val completed by store.lessons[CompletedLessonsQuery(goalId)].collectShown()

    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        Text(
            stringResource(R.string.savedlessons_empty),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        BookmarkHint(
            completed.value
                ?.`data`
                ?.firstOrNull()
                ?.title,
        )
    }
}

/** A lesson's top bar, drawn small with its bookmark ringed, shows where saving happens. */
@Composable
private fun BookmarkHint(title: String?) {
    val line = MaterialTheme.colorScheme.outlineVariant
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val rule = MaterialTheme.colorScheme.surfaceContainerHighest
    val energy = MaterialTheme.zoonk.energy
    val shape = RoundedCornerShape(ZoonkRadius.xl)

    Column(
        Modifier
            .widthIn(max = 448.dp)
            .fillMaxWidth()
            .clip(shape)
            .border(1.dp, line, shape)
            .clearAndSetSemantics {},
    ) {
        Row(
            Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(painterResource(R.drawable.ic_close), null, Modifier.size(20.dp), tint = muted)
            Text(
                title.orEmpty(),
                Modifier.weight(1f),
                style = MaterialTheme.typography.titleSmall,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Box(
                Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(energy.copy(alpha = 0.15f))
                    .border(2.dp, energy.copy(alpha = 0.4f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(painterResource(R.drawable.ic_bookmark), null, Modifier.size(18.dp), tint = energy)
            }
            Icon(painterResource(R.drawable.ic_more_horiz), null, Modifier.size(20.dp), tint = muted)
        }
        HorizontalDivider(color = line)
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            listOf(0.66f, 0.92f, 0.8f, 0.5f).forEach { width ->
                Box(
                    Modifier
                        .fillMaxWidth(width)
                        .height(8.dp)
                        .clip(CircleShape)
                        .background(rule),
                )
            }
        }
    }
}

/** A list's rows reach its edges, a line between each. */
@Composable
private fun Divided(
    divided: Boolean,
    content: @Composable () -> Unit,
) {
    Column(Modifier.bleed(LIST_ITEM_INSET), verticalArrangement = Arrangement.Top) {
        if (divided) ListDivider()
        content()
    }
}

/** Main's page shows this many saves before Show more. */
private const val SHOWN_FIRST = 50
