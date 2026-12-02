package com.zoonk.android.ui.testing

import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.SemanticsNodeInteractionCollection
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText

/**
 * A node that shows [text] or says it to TalkBack: a limit's row draws only what's limited ("Messages") and says
 * the whole sentence ("You've used your messages. …").
 */
fun hasSaying(text: String): SemanticsMatcher = hasText(text, substring = true) or hasContentDescription(text, substring = true)

fun SemanticsNodeInteractionsProvider.onNodeSaying(text: String): SemanticsNodeInteraction = onNode(hasSaying(text))

fun SemanticsNodeInteractionsProvider.onAllNodesSaying(text: String): SemanticsNodeInteractionCollection = onAllNodes(hasSaying(text))
