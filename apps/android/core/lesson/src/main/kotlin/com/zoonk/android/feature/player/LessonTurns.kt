package com.zoonk.android.feature.player

import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.LayoutDirection
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.enterHint
import kotlin.math.abs

/** A swipe turns a lesson's screens, each way only while it has somewhere to go. */
@Composable
fun Modifier.turnsScreens(
    onBack: (() -> Unit)?,
    onForward: (() -> Unit)?,
): Modifier {
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val back by rememberUpdatedState(onBack)
    val forward by rememberUpdatedState(onForward)

    return pointerInput(isRtl) {
        var travelled = 0f
        detectHorizontalDragGestures(
            onDragStart = { travelled = 0f },
            onHorizontalDrag = { _, amount -> travelled += amount },
            onDragEnd = {
                val goesForward = if (isRtl) travelled > 0 else travelled < 0
                if (abs(travelled) > SWIPE_DISTANCE * density) (if (goesForward) forward else back)?.invoke()
            },
        )
    }
}

private const val SWIPE_DISTANCE = 96f

/** The way back to the screen before, then a lesson's own actions. */
@Composable
fun LessonStepActions(
    onBack: () -> Unit,
    backEnabled: Boolean,
    ask: (@Composable () -> Unit)? = null,
    content: @Composable (Modifier) -> Unit,
) {
    // Drawn while it can't go back too, so the bar's buttons keep their places from screen to screen.
    val back: @Composable () -> Unit = {
        OutlinedIconButton(onClick = onBack, enabled = backEnabled) {
            Icon(painterResource(R.drawable.ic_chevron_left), contentDescription = stringResource(R.string.player_previous_screen))
        }
    }

    TaskActions(back, ask = ask, content = content)
}

/** On a screen with a ring the picture is what's pressed, so the bar's own way on is quiet. */
@Composable
fun RingedContinueButton(
    onClick: () -> Unit,
    modifier: Modifier,
) = OutlinedButton(onClick, modifier, trailingIcon = enterHint()) { Text(stringResource(R.string.player_action_continue)) }

val LessonStep.pictureUrls: List<String> get() = listOfNotNull(image?.url) + optionPictures.values.map { it.url }

/** The next screens' pictures load ahead, so they show at once when someone gets there. */
@Composable
fun PreloadPictures(urls: List<String>) {
    val pictures = LocalPrivatePictures.current ?: return
    val context = LocalContext.current

    LaunchedEffect(urls, pictures.session) {
        urls.forEach { url -> pictures.images.loader.enqueue(pictures.images.request(context, url, pictures.session)) }
    }
}
