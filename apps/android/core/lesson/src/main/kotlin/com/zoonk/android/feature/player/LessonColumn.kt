package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.PrimaryLabel
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.BeforeFold

/** The room between a lesson screen's parts. */
val COLUMN_SPACING = 20.dp

/** The column every screen of the lesson reads in, centered on wide windows. */
@Composable
fun LessonColumn(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        Column(
            modifier = Modifier.taskColumn(),
            verticalArrangement = Arrangement.spacedBy(COLUMN_SPACING),
            content = content,
        )
    }
}

/** For a screen with one decision, such as a gate or a wait. */
@Composable
fun LessonColumnBeforeFold(content: @Composable ColumnScope.() -> Unit) {
    BeforeFold { beforeFold -> LessonColumn(beforeFold.padding(vertical = 24.dp), content) }
}

fun PrimaryLabel.actionLabel(): Int =
    when (this) {
        PrimaryLabel.Check -> R.string.player_action_check
        PrimaryLabel.Keep -> R.string.player_keep_this_one
        PrimaryLabel.SaveRule -> R.string.player_save_rule
        PrimaryLabel.Confirm -> R.string.player_action_confirm
        PrimaryLabel.Continue -> R.string.player_action_continue
        PrimaryLabel.NextStep -> R.string.player_action_next_step
        PrimaryLabel.SeeAnswer -> R.string.player_action_see_answer
        PrimaryLabel.SeeHowItWent -> R.string.player_action_see_how_it_went
        PrimaryLabel.Start -> R.string.player_action_start
        PrimaryLabel.TryAgain -> R.string.player_action_try_again
    }
