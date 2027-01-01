package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** TalkBack drops words that come with the tap it's still telling about. */
private const val TAP_READ_MILLIS = 100L

/** Long enough for TalkBack to read the region, which then empties so nobody moving through the screen meets its words twice. */
private const val TAKEN_MILLIS = 1000L

private val NOTHING = AnnotatedString("")

/**
 * Continue keeps TalkBack's focus, so it hears what each new screen says from here (main's `ScreenSaid`). The one a lesson opens on
 * is read as the lesson opens. Call it after the screen: TalkBack never meets what another piece covers.
 */
@Composable
internal fun ScreenSaid(
    place: Int,
    words: AnnotatedString,
) {
    // Kept, so a screen drawn again by a fold or a rotation isn't said again.
    var heard by rememberSaveable { mutableIntStateOf(place) }
    var said by remember { mutableStateOf(NOTHING) }
    val latest by rememberUpdatedState(words)

    LaunchedEffect(place) {
        said = NOTHING
        if (place == heard) return@LaunchedEffect
        heard = place
        delay(TAP_READ_MILLIS)
        said = latest
        delay(TAKEN_MILLIS)
        said = NOTHING
    }

    Box(
        Modifier.size(1.dp).semantics {
            // Over the screen they left, which may still be being read.
            liveRegion = LiveRegionMode.Assertive
            text = said
        },
    )
}
