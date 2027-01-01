package com.zoonk.schools.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.steps.LessonIconImage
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
    modifier: Modifier = Modifier,
    picture: LessonIcon? = null,
    unwritten: Boolean = false,
    @DrawableRes sticker: Int = kind.sticker,
) {
    if (picture != null) {
        LessonIconImage(picture, size, modifier, ink = MaterialTheme.colorScheme.onSurface.takeIf { unwritten })
    } else {
        Image(
            painterResource(sticker),
            contentDescription = null,
            modifier = modifier.size(size),
            colorFilter = if (unwritten) ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }) else null,
        )
    }
}

@Composable
fun SubjectPicture(
    subjectKey: String?,
    size: Dp,
    languages: List<String> = emptyList(),
    picture: LessonIcon? = null,
    unwritten: Boolean = false,
) = KindPicture(PictureKind.Lesson, size, picture = picture, unwritten = unwritten, sticker = subjectSticker(subjectKey, languages))
