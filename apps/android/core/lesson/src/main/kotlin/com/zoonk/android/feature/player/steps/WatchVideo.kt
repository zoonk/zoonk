package com.zoonk.android.feature.player.steps

import android.content.pm.ActivityInfo
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.retain.retain
import androidx.compose.ui.AbsoluteAlignment
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.ui.components.FullScreenDialog
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.windowHeight
import com.zoonk.android.ui.scaffold.CloseButton
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.ZoonkTheme
import java.io.Serializable

/** A company's own video, on the page of the host it's on. */
data class CompanyVideo(
    val url: String,
    /** What the lesson or the course it's in is called. */
    val title: String,
    val companySlug: String,
) : Serializable

/** The play button over a picture of a moment of a video. */
class PictureVideo(
    val title: String,
    /** All of a video, and not one step's part of it. */
    val isWhole: Boolean,
    val onWatch: () -> Unit,
)

/**
 * Main's `WatchVideo`. The screen holds what's open and shows its [VideoScreen], so it goes on when a turned phone lays the
 * screen out another way.
 */
@Composable
fun BoxScope.WatchVideo(
    video: PictureVideo,
    isAtLeft: Boolean = false,
) {
    val corner = if (isAtLeft) AbsoluteAlignment.BottomLeft else AbsoluteAlignment.BottomRight

    OutlinedIconButton(
        onClick = video.onWatch,
        modifier =
            if (video.isWhole) {
                Modifier.align(Alignment.Center).size(64.dp)
            } else {
                Modifier.align(corner).padding(8.dp).size(36.dp)
            },
        shape = CircleShape,
        // It lies on any picture, light or dark, in every theme.
        colors = IconButtonDefaults.outlinedIconButtonColors(containerColor = Color.Black.copy(alpha = 0.75f), contentColor = Color.White),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.3f)),
    ) {
        Icon(
            painterResource(R.drawable.ic_play_arrow_filled),
            stringResource(R.string.player_watch, video.title),
            Modifier.size(if (video.isWhole) 36.dp else 20.dp),
        )
    }
}

/** Nothing of the video's host loads before this opens, so it never learns who only read the lesson. */
@Composable
fun VideoScreen(
    video: CompanyVideo,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val player = retain(video.url) { VideoPlayer(context.applicationContext, video) }

    if (player.view == null || player.isLost) {
        LaunchedEffect(Unit) {
            onClose()
            openWebPage(context, video.url)
        }
        return
    }

    TurnSideways(player.isTurned)
    FullScreenDialog(onDismissRequest = onClose, darkTheme = true) {
        ZoonkTheme(darkTheme = true) {
            if (windowHeight() < TALL) {
                SidewaysVideo(player, video.title, onClose)
            } else {
                TaskScaffold(
                    onClose = onClose,
                    title = { Text(video.title, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center) },
                ) { padding ->
                    Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { Playing(player) }
                }
            }
        }
    }
}

@Composable
private fun TurnSideways(isTurned: Boolean) {
    val activity = LocalActivity.current ?: return
    DisposableEffect(activity, isTurned) {
        if (isTurned) activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        onDispose {
            if (isTurned && !activity.isChangingConfigurations) {
                activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            }
        }
    }
}

/** Under this a window is a phone on its side, which the video fills. */
private val TALL = 480.dp
private const val VIDEO_RATIO = 16f / 9

@Composable
private fun SidewaysVideo(
    player: VideoPlayer,
    title: String,
    onClose: () -> Unit,
) {
    HideSystemBars()
    Surface(Modifier.fillMaxSize().semantics { paneTitle = title }, color = Color.Black, contentColor = Color.White) {
        Playing(player, Modifier.wrapContentSize())
        CloseButton(
            onClose,
            Modifier
                .wrapContentSize(Alignment.TopStart)
                .safeDrawingPadding()
                .padding(8.dp)
                .background(Color.Black.copy(alpha = 0.5f), CircleShape),
        )
    }
}

@Composable
private fun HideSystemBars() {
    val view = LocalView.current
    DisposableEffect(view) {
        val bars = (view.parent as? DialogWindowProvider)?.window?.let { WindowCompat.getInsetsController(it, view) }
        bars?.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        bars?.hide(WindowInsetsCompat.Type.systemBars())
        onDispose { bars?.show(WindowInsetsCompat.Type.systemBars()) }
    }
}

@Composable
private fun Playing(
    player: VideoPlayer,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val view = player.view ?: return

    DisposableEffect(player, context) {
        player.show(context)
        onDispose { player.hide() }
    }
    LifecycleResumeEffect(player) {
        view.onResume()
        onPauseOrDispose { view.onPause() }
    }
    AndroidView(
        factory = {
            player.detach()
            view
        },
        modifier = modifier.aspectRatio(VIDEO_RATIO).background(MaterialTheme.colorScheme.background),
    )
}
