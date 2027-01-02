package com.zoonk.schools.ui

import android.graphics.BitmapFactory
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.steps.LessonIconImage
import com.zoonk.android.feature.player.steps.outlined
import com.zoonk.api.models.LessonIcon
import com.zoonk.schools.R

@DrawableRes
fun subjectSticker(
    subjectKey: String?,
    languages: List<String> = emptyList(),
): Int {
    val language = languageSubjects[subjectKey]
    if (language != null) {
        return if (languages.isEmpty() || languages.first().startsWith(language)) {
            R.drawable.school_sticker_open_book
        } else {
            PictureKind.Talk.sticker
        }
    }
    return subjectStickers[subjectKey] ?: PictureKind.Lesson.sticker
}

@Composable
fun KindPicture(
    kind: PictureKind,
    size: Dp = 72.dp,
    picture: LessonIcon? = null,
    unwritten: Boolean = false,
    @DrawableRes sticker: Int = kind.sticker,
) {
    val ink = MaterialTheme.colorScheme.onSurfaceVariant
    when {
        picture != null -> LessonIconImage(picture, size, ink = ink.takeIf { unwritten })
        unwritten -> LinePicture(sticker, size, ink)
        else -> Image(painterResource(sticker), contentDescription = null, modifier = Modifier.size(size))
    }
}

@Composable
private fun LinePicture(
    @DrawableRes sticker: Int,
    size: Dp,
    ink: Color,
) {
    val resources = LocalResources.current
    val pixels = with(LocalDensity.current) { size.roundToPx() }
    val lines =
        remember(resources, sticker, ink, pixels) {
            BitmapFactory.decodeResource(resources, sticker).outlined(ink, pixels).asImageBitmap()
        }
    Image(lines, contentDescription = null, modifier = Modifier.size(size))
}

@Composable
fun SubjectPicture(
    subjectKey: String?,
    size: Dp,
    languages: List<String> = emptyList(),
    picture: LessonIcon? = null,
    unwritten: Boolean = false,
) = KindPicture(PictureKind.Lesson, size, picture = picture, unwritten = unwritten, sticker = subjectSticker(subjectKey, languages))
