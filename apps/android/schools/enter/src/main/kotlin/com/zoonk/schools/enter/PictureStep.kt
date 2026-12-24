package com.zoonk.schools.enter

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.ui.StepPage
import com.zoonk.android.R as ZoonkR

private class KeyPicture(
    val name: String,
    @param:DrawableRes val art: Int,
    @param:StringRes val label: Int,
)

/** By the names the API knows, in the order every device draws them, since a child learns the place too. */
private val PICTURES =
    listOf(
        KeyPicture("sun", R.drawable.key_sun, R.string.school_picture_sun),
        KeyPicture("fish", R.drawable.key_fish, R.string.school_picture_fish),
        KeyPicture("house", R.drawable.key_house, R.string.school_picture_house),
        KeyPicture("apple", R.drawable.key_apple, R.string.school_picture_apple),
        KeyPicture("boat", R.drawable.key_boat, R.string.school_picture_boat),
        KeyPicture("star", R.drawable.key_star, R.string.school_picture_star),
        KeyPicture("tree", R.drawable.key_tree, R.string.school_picture_tree),
        KeyPicture("cat", R.drawable.key_cat, R.string.school_picture_cat),
        KeyPicture("ball", R.drawable.key_ball, R.string.school_picture_ball),
        KeyPicture("moon", R.drawable.key_moon, R.string.school_picture_moon),
        KeyPicture("flower", R.drawable.key_flower, R.string.school_picture_flower),
        KeyPicture("umbrella", R.drawable.key_umbrella, R.string.school_picture_umbrella),
    )

private const val PICTURES_TO_TAP = 4

/**
 * Their pictures in order. None stays marked after the tap, so whoever sits beside them learns nothing from the screen, and what
 * they tapped is in memory only.
 */
@Composable
internal fun PictureStep(
    number: Long,
    className: String,
    problem: EnterProblem?,
    busy: Boolean,
    onBack: () -> Unit,
    onTapped: (given: String) -> Unit,
) {
    val tapped = remember(number) { mutableStateListOf<String>() }
    var isLoud by rememberSaveable { mutableStateOf(false) }
    val voice = rememberVoice()
    val locale = currentLocale()

    StepPage(title = null, onBack = onBack, width = PICTURES_WIDTH, gap = 0.dp, actions = {
        IconToggleButton(checked = isLoud, onCheckedChange = { isLoud = it }) {
            Icon(
                painterResource(if (isLoud) ZoonkR.drawable.ic_volume_up else R.drawable.ic_volume_off),
                contentDescription = stringResource(R.string.school_enter_say_aloud),
            )
        }
    }) {
        val tapYours = stringResource(R.string.school_enter_pictures)
        Column(
            Modifier
                .align(Alignment.CenterHorizontally)
                .semantics(mergeDescendants = true) {
                    heading()
                    contentDescription = "$tapYours, $number, $className"
                },
            Arrangement.spacedBy(8.dp),
            Alignment.CenterHorizontally,
        ) {
            Box(
                Modifier.size(80.dp).background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape),
                contentAlignment = Alignment.Center,
            ) { Text(number.toString(), style = MaterialTheme.typography.headlineMedium) }
            Text(className, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelLarge)
        }
        // A wrong try's marks stay until the next one begins.
        val isWrong = problem != null && tapped.isEmpty()
        TappedDots(if (busy) PICTURES_TO_TAP else tapped.size, isWrong, problem, Modifier.align(Alignment.CenterHorizontally))
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val columns = if (maxWidth < 480.dp) 3 else 4
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                PICTURES.chunked(columns).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        row.forEach { picture ->
                            val label = stringResource(picture.label)
                            Box(
                                Modifier
                                    .weight(1f)
                                    .aspectRatio(1f)
                                    .clip(RoundedCornerShape(24.dp))
                                    .background(MaterialTheme.colorScheme.surfaceContainerLow)
                                    .clickable(enabled = !busy, role = Role.Button, onClickLabel = null) {
                                        if (isLoud) voice.say(label, locale)
                                        tapped += picture.name
                                        if (tapped.size == PICTURES_TO_TAP) {
                                            onTapped(tapped.joinToString(" "))
                                            tapped.clear()
                                        }
                                    }.semantics { contentDescription = label },
                                contentAlignment = Alignment.Center,
                            ) { Image(painterResource(picture.art), contentDescription = null, Modifier.fillMaxSize(PICTURE_SHARE)) }
                        }
                    }
                }
            }
        }
    }
}

/** How many are tapped, and never which. */
@Composable
private fun TappedDots(
    count: Int,
    isWrong: Boolean,
    problem: EnterProblem?,
    modifier: Modifier,
) {
    val said =
        when {
            isWrong && problem == EnterProblem.Wrong -> stringResource(R.string.school_enter_pictures_wrong)
            isWrong -> stringResource(R.string.school_enter_failed)
            else -> stringResource(R.string.school_enter_pictures_count, count, PICTURES_TO_TAP)
        }
    Column(
        modifier.height(88.dp).semantics(mergeDescendants = true) {
            liveRegion = LiveRegionMode.Polite
            contentDescription = said
        },
        Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
        Alignment.CenterHorizontally,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(PICTURES_TO_TAP) { index ->
                if (isWrong && problem == EnterProblem.Wrong) {
                    Icon(painterResource(ZoonkR.drawable.ic_close), null, Modifier.size(18.dp), MaterialTheme.colorScheme.error)
                } else {
                    val colors = MaterialTheme.colorScheme
                    Box(
                        Modifier.size(16.dp).background(
                            if (index <
                                count
                            ) {
                                colors.onSurface
                            } else {
                                colors.surfaceContainerHighest
                            },
                            CircleShape,
                        ),
                    )
                }
            }
        }
        // Three crosses say "not those"; a lost connection has no mark a child would know.
        if (isWrong && problem != EnterProblem.Wrong) {
            Text(
                said,
                Modifier.clearAndSetSemantics {},
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun rememberVoice(): PictureVoice {
    val context = LocalContext.current
    val voice = remember { PictureVoice(context.applicationContext) }
    DisposableEffect(voice) { onDispose { voice.close() } }
    return voice
}

private val PICTURES_WIDTH = 600.dp
private const val PICTURE_SHARE = 0.62f
