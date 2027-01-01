package com.zoonk.schools.student.study

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.ResourcePage

/** A page drawn from one read: its title at once, then what the school answers. */
@Composable
internal fun <T : Any> ReadPage(
    title: String,
    resource: Resource<T>,
    navigator: SchoolNavigator,
    canTalk: Boolean = true,
    heading: @Composable (T) -> Unit = { PageTitleRow(title) },
    actions: @Composable RowScope.() -> Unit = {},
    /** The page's main action, or null where what was read has none. */
    bottomBar: (T) -> (@Composable ColumnScope.() -> Unit)? = { null },
    content: @Composable ColumnScope.(T) -> Unit,
) {
    val state by resource.collectShown()
    ResourcePage(title, resource, state, { navigator.back() }, actions = {
        actions()
        if (canTalk) TalkButton(navigator)
    }, bottomBar = state.value?.let(bottomBar)) { shown ->
        PageColumn {
            heading(shown)
            content(shown)
        }
    }
}
