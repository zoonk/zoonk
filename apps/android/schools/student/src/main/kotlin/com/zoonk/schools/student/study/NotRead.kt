package com.zoonk.schools.student.study

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.player.LessonColumnBeforeFold
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StopMessage
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.schools.R
import com.zoonk.schools.navigation.SchoolNavigator
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** What stands where a task would be while it isn't here: on its way, not reached, or not theirs. */
@Composable
internal fun NotRead(
    state: LoadState<*>,
    resource: Resource<*>,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    /** One answer for what isn't there and what isn't this student's. */
    gone: String? = null,
) {
    val scope = rememberCoroutineScope()
    val error = (state as? LoadState.Failed)?.error
    if (error == null) {
        TaskScaffold(onClose = onClose, reserveActions = true) { bars -> PageLoading(Modifier.padding(bars)) }
        return
    }
    if (error == ApiError.NotFound && gone != null) {
        StudyStop(ZoonkR.drawable.ic_error, gone, navigator, onClose)
        return
    }
    TaskScaffold(onClose = onClose, actions = { StudyMenu(navigator) }) { bars ->
        Box(Modifier.padding(bars).fillMaxSize()) {
            if (error == ApiError.NotFound) {
                NotFoundMessage(onGoHome = onClose)
            } else {
                LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
            }
        }
    }
}

/** One line where the work would be, and the way on. */
@Composable
internal fun StudyStop(
    @DrawableRes icon: Int,
    title: String,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    action: @Composable (main: Modifier) -> Unit = { main -> ToToday(onClose, main) },
) {
    TaskScaffold(
        onClose = onClose,
        actions = { StudyMenu(navigator) },
        lonePage = true,
        bottomBar = { TaskActionBar { TaskActions(content = action) } },
    ) { bars ->
        Box(Modifier.padding(bars)) {
            LessonColumnBeforeFold { StopMessage(icon, title, description = null) }
        }
    }
}

@Composable
internal fun ToToday(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    isHeard: Boolean = false,
) {
    Button(onClick = onClick, modifier = modifier) {
        StudyLabel(stringResource(R.string.school_place_today), ZoonkR.drawable.ic_home, isHeard)
    }
}
