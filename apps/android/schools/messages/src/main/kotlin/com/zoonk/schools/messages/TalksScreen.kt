package com.zoonk.schools.messages

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.hasContent
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.StatusMessage
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.ui.ColumnList
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.audienceName
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

private val FACE = 40.dp

/** Everyone this person is writing with, the last one first. A dot is something they haven't read. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TalksScreen(
    store: TalksStore,
    schools: List<WhoAmIOutputSchoolsInner>,
    /** What starts a talk, beside the title. */
    actions: @Composable () -> Unit,
    onOpen: (ListTalksOutputInner) -> Unit,
) {
    val state by store.talks.collectShown()
    val isRefreshing by store.talks.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { scope.launch { store.talks.refresh() } }

    TabRootScaffold { padding ->
        PullToRefreshBox(isRefreshing && state.hasContent, refresh, Modifier.padding(padding).fillMaxSize()) {
            when (val shown = state) {
                is LoadState.Loaded -> {
                    val talks = shown.value
                    val isSeveral = talks.distinctBy { it.schoolId }.size > 1
                    ColumnList(PAGE_WIDTH) {
                        item(contentType = "title") {
                            PageTitleRow(
                                stringResource(R.string.school_messages),
                                Modifier.padding(bottom = 12.dp),
                                Alignment.CenterVertically,
                            ) {
                                actions()
                            }
                        }
                        itemsIndexed(talks, key = { _, talk -> talk.id }, contentType = { _, _ -> "talk" }) { index, talk ->
                            Column(Modifier.bleed(16.dp)) {
                                if (index > 0) ListDivider()
                                TalkRow(talk, schools.firstOrNull { it.id == talk.schoolId }, isSeveral) { onOpen(talk) }
                            }
                        }
                    }
                }

                LoadState.Empty -> {
                    Column(Modifier.centeredColumn(PAGE_WIDTH).padding(pagePadding())) {
                        PageTitleRow(stringResource(R.string.school_messages), verticalAlignment = Alignment.CenterVertically) { actions() }
                        StatusMessage(ZoonkR.drawable.ic_chat_bubble, stringResource(R.string.school_messages_none), description = null) {}
                    }
                }

                is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = refresh)
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

@Composable
private fun TalkRow(
    talk: ListTalksOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    isSeveral: Boolean,
    onOpen: () -> Unit,
) {
    val name = talk.audience?.let { audienceName(it) } ?: talk.name ?: school?.name.orEmpty()
    val children = formatList(talk.children, currentLocale()).takeIf { talk.children.isNotEmpty() }
    ListRow(
        headline = { Text(listOf(name, children).factsLine(), maxLines = 2, overflow = TextOverflow.Ellipsis) },
        onClick = onOpen,
        leading = { Who(talk, school) },
        leadingIsGlyph = false,
        supporting = {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(talk.words, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (isSeveral && talk.name != null && school != null) SchoolCrest(school.shown, size = 18.dp, isNamed = true)
            }
        },
        meta = if (talk.isNew) ({ NewDot() }) else null,
    )
}

@Composable
private fun NewDot() {
    val label = stringResource(R.string.school_messages_new)
    Box(
        Modifier
            .size(10.dp)
            .background(MaterialTheme.colorScheme.onSurface, CircleShape)
            .semantics { contentDescription = label },
    )
}

/** The other person, a group for a message to many, or the school when it wrote itself. */
@Composable
private fun Who(
    talk: ListTalksOutputInner,
    school: WhoAmIOutputSchoolsInner?,
) {
    val size = FACE * glyphScale()
    val initials = talk.initials
    when {
        initials != null -> {
            Face(initials, size = size)
        }

        talk.audience != null -> {
            Box(
                Modifier.size(size).background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape),
                contentAlignment = Alignment.Center,
            ) { MarkIcon(ZoonkR.drawable.ic_group, tint = MaterialTheme.colorScheme.onSurface) }
        }

        school != null -> {
            SchoolCrest(school.shown, size = FACE)
        }
    }
}

internal val WhoAmIOutputSchoolsInner.shown get() = ShownSchool(name, color, crestUrl)
