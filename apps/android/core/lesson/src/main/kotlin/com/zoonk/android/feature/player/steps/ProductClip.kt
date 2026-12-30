package com.zoonk.android.feature.player.steps

import android.view.TextureView
import androidx.annotation.OptIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.AbsoluteAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.PictureArea
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.components.showing
import com.zoonk.android.ui.theme.animationsOff

/**
 * A picture moving over its still, silent and in a loop. It holds still for whoever asked their phone for less motion until
 * they play it, and the still stays when it can't play.
 */
@Composable
internal fun ProductClip(
    url: String,
    frame: PictureArea,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val pictures = LocalPrivatePictures.current
    val isStill = animationsOff()
    var plays by rememberSaveable(url) { mutableStateOf(!isStill) }
    var failed by remember(url) { mutableStateOf(false) }
    val player = remember(url, pictures?.session) { ExoPlayer.Builder(context).silentLoop(url, pictures) }

    DisposableEffect(player) {
        val listener =
            object : Player.Listener {
                override fun onPlayerError(error: PlaybackException) {
                    failed = true
                }
            }
        player.addListener(listener)
        onDispose {
            player.removeListener(listener)
            player.release()
        }
    }
    LifecycleStartEffect(player, plays) {
        player.playWhenReady = plays
        onStopOrDispose { player.pause() }
    }

    if (failed) return

    Box(modifier) {
        AndroidView(
            factory = { TextureView(it).apply { isOpaque = false } },
            modifier = Modifier.fillMaxSize().showing(frame).clearAndSetSemantics {},
            update = player::setVideoTextureView,
        )
        OutlinedIconButton(
            onClick = { plays = !plays },
            modifier = Modifier.align(AbsoluteAlignment.BottomRight).padding(8.dp),
            colors =
                IconButtonDefaults.outlinedIconButtonColors(
                    containerColor = MaterialTheme.colorScheme.background.copy(alpha = BUTTON_ALPHA),
                    contentColor = MaterialTheme.colorScheme.onSurface,
                ),
        ) {
            Icon(
                painterResource(if (plays) R.drawable.ic_pause else R.drawable.ic_play_arrow),
                contentDescription = stringResource(if (plays) R.string.player_clip_pause else R.string.player_clip_play),
            )
        }
    }
}

@OptIn(UnstableApi::class)
private fun ExoPlayer.Builder.silentLoop(
    url: String,
    pictures: PrivatePictures?,
): ExoPlayer {
    val source = DefaultHttpDataSource.Factory().setDefaultRequestProperties(pictures?.headers(url).orEmpty())
    return setMediaSourceFactory(DefaultMediaSourceFactory(source)).build().apply {
        trackSelectionParameters = trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true).build()
        repeatMode = Player.REPEAT_MODE_ONE
        setMediaItem(MediaItem.fromUri(url))
        prepare()
    }
}

private const val BUTTON_ALPHA = 0.9f
