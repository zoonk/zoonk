package com.zoonk.android.feature.player.steps

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.Eyebrow

@Composable
internal fun LessonMapStepView(content: StepContent.Map) {
    ReadScene {
        Eyebrow(
            stringResource(R.string.player_lesson_map),
            Modifier.semantics(mergeDescendants = true) { heading() },
            icon = R.drawable.ic_lan,
        )
        LessonMapView(content)
    }
}
