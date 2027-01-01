package com.zoonk.schools.student.study

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

private val MARK_SIZE = 28.dp

/** What a button says, or for a child who doesn't read yet its mark, whose name TalkBack still hears. */
@Composable
internal fun StudyLabel(
    words: String,
    @DrawableRes mark: Int,
    isHeard: Boolean,
) {
    if (isHeard) Icon(painterResource(mark), contentDescription = words, Modifier.size(MARK_SIZE)) else Text(words)
}
