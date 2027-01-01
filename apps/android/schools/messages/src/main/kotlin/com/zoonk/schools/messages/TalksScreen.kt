package com.zoonk.schools.messages

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.hasContent
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.ui.ColumnList
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.TalkRow
import kotlinx.coroutines.launch
import java.util.UUID

/** Everyone this person is writing with, the last one first: what was said last, by whom and when. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TalksScreen(
    app: SchoolsContainer,
    schools: List<WhoAmIOutputSchoolsInner>,
    /** What starts a talk, beside the title. */
    actions: @Composable (List<ListChildrenOutputInner>) -> Unit,
    onOpen: (ListTalksOutputInner) -> Unit,
) {
    val store = app.talks
    val children =
        if (schools.any { it.isFamily }) {
            val family by app.today.family.collectShown()
            family.value?.children.orEmpty()
        } else {
            emptyList()
        }
    val teachers = mutableMapOf<String, Set<String>>()
    for (child in children) {
        key(child.id) {
            val people by app.family.teachers(UUID.fromString(child.id)).collectShown()
            teachers[child.id] = people.value.orEmpty().mapTo(mutableSetOf()) { it.id }
        }
    }
    val state by store.talks.collectShown()
    val isRefreshing by store.talks.isRefreshing.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val refresh: () -> Unit = { scope.launch { store.talks.refresh() } }

    TabRootScaffold { padding ->
        PullToRefreshBox(isRefreshing && state.hasContent, refresh, Modifier.padding(padding).fillMaxSize()) {
            if (state == LoadState.Empty) {
                Column(Modifier.centeredColumn(PAGE_WIDTH).padding(pagePadding())) {
                    PageTitleRow(stringResource(R.string.school_messages), verticalAlignment = Alignment.CenterVertically) {
                        actions(children)
                    }
                    SchoolCover(stringResource(R.string.school_messages_none), PictureKind.Message, ground = CoverGround.Calm)
                }
                return@PullToRefreshBox
            }
            ResourceContent(state, onRetry = refresh) { talks ->
                val isSeveral = talks.distinctBy { it.schoolId }.size > 1
                ColumnList(PAGE_WIDTH) {
                    item(contentType = "title") {
                        PageTitleRow(
                            stringResource(R.string.school_messages),
                            Modifier.padding(bottom = 12.dp),
                            Alignment.CenterVertically,
                        ) {
                            actions(children)
                        }
                    }
                    itemsIndexed(talks, key = { _, talk -> talk.id }, contentType = { _, _ -> "talk" }) { index, talk ->
                        Column(Modifier.bleed(16.dp)) {
                            if (index > 0) ListDivider()
                            val isTeacher = talk.childIds.any { talk.withId in teachers[it].orEmpty() }
                            TalkRow(talk, schools.firstOrNull { it.id == talk.schoolId }, isSeveral, isTeacher) { onOpen(talk) }
                        }
                    }
                }
            }
        }
    }
}
