package com.zoonk.android.feature.memory

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.QueuedSaves
import com.zoonk.android.data.Resource
import com.zoonk.android.data.perform
import com.zoonk.api.models.Memory
import com.zoonk.api.models.MemoryChangeReference
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemoryFactDeletionChange
import com.zoonk.api.models.MemoryFactUpdate
import com.zoonk.api.models.MemorySettingsUpdate
import com.zoonk.api.models.MemoryUndoInput
import java.util.UUID

interface MemoryApi {
    suspend fun memory(session: AuthenticatedSession): Memory

    suspend fun setEnabled(
        session: AuthenticatedSession,
        enabled: Boolean,
    ): Boolean

    suspend fun updateFact(
        session: AuthenticatedSession,
        id: UUID,
        statement: String,
    ): MemoryFact

    suspend fun deleteFact(
        session: AuthenticatedSession,
        id: UUID,
    ): MemoryFactDeletionChange

    /** Throws a 409 when one of [changes] was undone or changed since. */
    suspend fun undo(
        session: AuthenticatedSession,
        changes: List<MemoryChangeReference>,
    )
}

class LiveMemoryApi(
    private val api: ApiClients,
) : MemoryApi {
    override suspend fun memory(session: AuthenticatedSession): Memory = perform { api.clients(session).memory.getCurrentUserMemory() }

    override suspend fun setEnabled(
        session: AuthenticatedSession,
        enabled: Boolean,
    ): Boolean = perform { api.clients(session).memory.updateCurrentUserMemorySettings(MemorySettingsUpdate(enabled)) }.enabled

    override suspend fun updateFact(
        session: AuthenticatedSession,
        id: UUID,
        statement: String,
    ): MemoryFact = perform { api.clients(session).memory.updateMemoryFact(id, MemoryFactUpdate(statement = statement)) }.fact

    override suspend fun deleteFact(
        session: AuthenticatedSession,
        id: UUID,
    ): MemoryFactDeletionChange = perform { api.clients(session).memory.deleteMemoryFact(id) }.change

    override suspend fun undo(
        session: AuthenticatedSession,
        changes: List<MemoryChangeReference>,
    ) {
        perform { api.clients(session).memory.createMemoryChangeReversal(MemoryUndoInput(changes)) }
    }
}

/** What the buddy remembers. Undoing restores facts the page doesn't have, so a change reads it all again. */
class MemoryStore(
    private val api: MemoryApi,
    cache: AppCache,
) {
    private val saves = QueuedSaves(cache, DataDomain.Memory, reread = true, fetch = api::memory)
    val memory: Resource<Memory> = saves.resource

    suspend fun setEnabled(enabled: Boolean): Boolean =
        saves.save({ it.copy(enabled = enabled) }, confirmed = { memory, saved -> memory?.copy(enabled = saved) }) {
            api.setEnabled(it, enabled)
        } is MutationResult.Done

    suspend fun updateFact(
        id: UUID,
        statement: String,
    ): Boolean =
        saves.save(
            optimistic = { it.copy(facts = it.facts.map { fact -> if (fact.id == id) fact.copy(statement = statement) else fact }) },
            confirmed = { memory, saved -> memory?.copy(facts = memory.facts.map { if (it.id == id) saved else it }) },
        ) { api.updateFact(it, id, statement) } is MutationResult.Done

    /** The change, for Undo; null when it wasn't deleted. */
    suspend fun deleteFact(id: UUID): MemoryFactDeletionChange? {
        val deleted = saves.save({ it.copy(facts = it.facts.filterNot { fact -> fact.id == id }) }) { api.deleteFact(it, id) }
        return (deleted as? MutationResult.Done)?.value
    }

    suspend fun undo(changes: List<MemoryChangeReference>): MutationResult<Unit> = saves.save({ it }) { api.undo(it, changes) }
}
