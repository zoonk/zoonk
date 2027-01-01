# Spreadsheets a school downloads

- **A table somebody downloads is an `.xlsx`,** since a CSV's commas open as one column in many countries' Excel. Only the full download's tables stay CSV, for other systems to read.
- **A column is made with its heading, its kind and its meaning** (`makeTab`), and the file's first tab explains every one from there. Text is always text, so a name that starts with "=" is never run.
- **Rows come a few at a time,** so a large school's are never all in memory.
- **Open a new file in LibreOffice,** which refused one our tests read whole, and check its sheets against the format's own schema (ECMA-376, `sml.xsd`). `xml:space` is the one thing it may complain of: Excel writes it too.
