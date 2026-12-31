package com.zoonk.android.ui.testing

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import com.zoonk.android.ui.theme.ZoonkTheme

/** Shows one thing after another in a test's window, and reads every word each one shows or says. */
class ShownWords(
    private val compose: ComposeContentTestRule,
) {
    private var content by mutableStateOf<@Composable () -> Unit>({})

    init {
        compose.setContent { ZoonkTheme { key(content) { content() } } }
    }

    /** What [content] shows once [then] is done to it, which has to be something: two blank screens would pass for alike. */
    fun of(
        then: () -> Unit = {},
        content: @Composable () -> Unit,
    ): List<String> = words(content, then).also { check(it.isNotEmpty()) { "Nothing is shown" } }

    fun isEmpty(content: @Composable () -> Unit): Boolean = words(content).isEmpty()

    private fun words(
        content: @Composable () -> Unit,
        then: () -> Unit = {},
    ): List<String> {
        this.content = content
        compose.waitForIdle()
        then()
        compose.waitForIdle()
        return compose.onAllNodes(isRoot(), useUnmergedTree = true).fetchSemanticsNodes().flatMap { it.words() }
    }
}

private fun SemanticsNode.words(): List<String> =
    config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
        config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } +
        listOfNotNull(config.getOrNull(SemanticsProperties.StateDescription)) +
        children.flatMap { it.words() }
