package com.zoonk.schools.files

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** One file on its way to whatever app shows it. One that can't be opened is said at the bottom of the screen. */
@Stable
class OpeningFile internal constructor(
    private val app: SchoolsContainer,
    private val context: Context,
    private val scope: CoroutineScope,
    private val url: String,
) {
    var isOpening by mutableStateOf(false)
        private set

    fun open() {
        if (isOpening) return
        isOpening = true
        scope.launch {
            if (!app.openedFiles.open(context, url)) app.snackbars.show(R.string.school_file_not_opened)
            isOpening = false
        }
    }
}

@Composable
fun rememberOpeningFile(
    app: SchoolsContainer,
    url: String,
): OpeningFile {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    return remember(app, context, scope, url) { OpeningFile(app, context, scope, url) }
}
