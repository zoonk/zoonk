package com.zoonk.schools.student.study

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import kotlinx.coroutines.launch

internal val PAGE_WIDTH = 720.dp

/** A page drawn from one read: its title at once, then what the school answers. */
@Composable
internal fun <T : Any> ReadPage(
    title: String,
    resource: Resource<T>,
    onBack: () -> Unit,
    actions: @Composable RowScope.() -> Unit = {},
    /** The page's main action, or null where what was read has none. */
    bottomBar: (T) -> (@Composable ColumnScope.() -> Unit)? = { null },
    content: @Composable ColumnScope.(T) -> Unit,
) {
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    PageScaffold(onBack = onBack, title = {
        Text(title)
    }, actions = actions, bottomBar = state.value?.let(bottomBar), columnWidth = PAGE_WIDTH) { bars ->
        Box(Modifier.padding(bars).fillMaxSize()) {
            when (val shown = state) {
                is LoadState.Loaded -> {
                    Column(
                        Modifier.verticalScroll(rememberBarScrollState()).centeredColumn(PAGE_WIDTH).padding(pagePadding()),
                        Arrangement.spacedBy(32.dp),
                    ) {
                        PageTitleRow(title)
                        content(shown.value)
                    }
                }

                is LoadState.Failed -> {
                    if (shown.error == ApiError.NotFound) {
                        NotFoundMessage(onGoHome = onBack)
                    } else {
                        LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                    }
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}
