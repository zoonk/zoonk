package com.zoonk.android.ui.code

import com.zoonk.android.feature.activities.code.CodeLanguages
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CommandLineTest {
    private fun starts(vararg lines: String) =
        readCommands(lines.joinToString("\n"), "bash", title = null, CodeLanguages.Bundled)?.map { it.isStart }

    @Test
    fun `starts a command on each line that isn't blank or a comment`() {
        assertEquals(listOf(false, true, false, true), starts("# Install it", "npm i marlowick", "", "npx marlowick init"))
    }

    @Test
    fun `goes on over a line that ends in a backslash, an open quote or a heredoc`() {
        assertEquals(listOf(true, false, true), starts("curl example.com \\", "  -H 'a: b'", "ls"))
        assertEquals(listOf(true, false, false, true), starts("curl -d '{", "  \"a\": 1", "}'", "ls"))
        assertEquals(listOf(true, false, false, true), starts("cat > .env <<'END'", "KEY=\"1", "END", "ls"))
        assertEquals(listOf(true, true), starts("echo \"it\\\"s\"", "ls"))
        assertEquals(listOf(true, true), starts("cat <<< hello", "ls"))
    }

    @Test
    fun `reads a program, a file and another language as no command`() {
        assertNull(starts("#!/bin/sh", "ls"))
        assertNull(starts("for file in *; do", "  ls", "done"))
        assertNull(starts("send() {", "  ls", "}"))
        assertNull(readCommands("ls", "bash", title = "run.sh", CodeLanguages.Bundled))
        assertNull(readCommands("ls", "python", title = null, CodeLanguages.Bundled))
        assertNull(readCommands("ls", language = null, title = null, CodeLanguages.Bundled))
    }
}
