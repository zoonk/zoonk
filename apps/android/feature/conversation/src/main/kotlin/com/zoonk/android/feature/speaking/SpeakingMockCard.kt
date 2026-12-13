package com.zoonk.android.feature.speaking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.KindDot
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.api.models.SpeakingMockExam
import java.util.UUID

@Composable
fun SpeakingMockCard(
    exam: SpeakingMockExam,
    goalId: UUID,
    paused: Boolean,
    open: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    from: String? = null,
    showStart: Boolean = true,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        MarkedLine(MaterialTheme.typography.titleSmall, mark = { KindDot(LearnKind.Conversation) }) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    stringResource(
                        if (exam ==
                            SpeakingMockExam.TOEFL
                        ) {
                            R.string.conversation_toefl_mock
                        } else {
                            R.string.conversation_ielts_mock
                        },
                    ),
                    Modifier.semantics { heading() },
                    style = MaterialTheme.typography.titleSmall,
                )
                Text(
                    stringResource(if (exam == SpeakingMockExam.TOEFL) R.string.speaking_mock_toefl else R.string.speaking_mock_ielts),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
        if (paused) {
            CallsPaused()
        } else if (showStart) {
            OutlinedButton(
                onClick = { open(AppRoute.Call("speakingMock", goalId.toString(), from = from)) },
                leadingIcon = { ButtonIcon(R.drawable.ic_play_arrow) },
            ) { Text(stringResource(R.string.speaking_mock_start)) }
        }
    }
}
