package com.zoonk.android.feature.activities.code

import com.zoonk.android.data.MutationResult
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.flow
import java.util.UUID

class ScriptedCodeRuns(
    var updates: List<CodeRunUpdate> = listOf(ended(printed("5050\n"))),
) : CodeRuns {
    val requests = mutableListOf<Pair<UUID, String>>()
    val languages = mutableListOf<String>()
    val inputs = mutableListOf<List<String>>()
    var gate: CompletableDeferred<Unit>? = null

    override fun run(
        requestId: UUID,
        language: String,
        code: String,
        input: List<String>,
    ) = flow {
        requests += requestId to code
        languages += language
        inputs += input
        val (progress, end) = updates.partition { it is CodeRunUpdate.Phase }
        progress.forEach { emit(it) }
        gate?.await()
        end.forEach { emit(it) }
    }

    companion object {
        const val RUN_ID = "ec8eedd5-7adf-48aa-b686-ed38e40340b5"

        fun printed(
            output: String,
            stop: ProgramStop = ProgramStop.Done,
            error: ProgramError? = null,
            errorOutput: String = "",
        ) = ProgramRun(error, errorOutput, output, stop, RUN_ID)

        fun ended(run: ProgramRun) = CodeRunUpdate.Ended(MutationResult.Done(run))
    }
}
