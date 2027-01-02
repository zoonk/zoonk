package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceContent
import kotlinx.coroutines.launch

/** A page of one thing a school keeps: its name and the way back at once, then what was read of it, whose [state] is shown. */
@Composable
fun <T : Any> ResourcePage(
    title: String?,
    resource: Resource<T>,
    state: LoadState<T>,
    onBack: () -> Unit,
    actions: @Composable RowScope.() -> Unit = {},
    bottomBar: (@Composable ColumnScope.() -> Unit)? = null,
    waiting: @Composable () -> Unit = { PageLoading() },
    content: @Composable (T) -> Unit,
) {
    val scope = rememberCoroutineScope()
    PageScaffold(
        onBack = onBack,
        title = { if (title != null) WholeWordsText(title, LocalTextStyle.current) },
        actions = actions,
        bottomBar = bottomBar,
        columnWidth = PAGE_WIDTH,
    ) { bars ->
        Box(Modifier.padding(bars).fillMaxSize()) {
            ResourceContent(state, onRetry = { scope.launch { resource.refresh() } }, onBack, waiting, content)
        }
    }
}
