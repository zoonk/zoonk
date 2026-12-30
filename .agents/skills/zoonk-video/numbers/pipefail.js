// A pipe that hides a failing test. Copy this file to start a card that shows code.
// Mark parts with <span class="bad|good|quiet">, and write & as &amp; and < as &lt; in the code.
window.NUMBERS = {
  name: "pipefail",
  copy: {
    en: {
      kicker: "One line, <b>two results</b>",
      title: "The tests failed.<br>The commit went through.",
      code: `$ pnpm test | tail -5 && git commit
<span class="bad">3 tests failed</span>
[main 4f2a91c] commit created

$ set -o pipefail; pnpm test | tail -5 && git commit
<span class="bad">3 tests failed</span>
<span class="good">(no commit)</span>`,
      foot: "Shortened output",
    },
    pt: {
      kicker: "Uma linha, <b>dois resultados</b>",
      title: "Os testes falharam.<br>O commit passou.",
      code: `$ pnpm test | tail -5 && git commit
<span class="bad">3 testes falharam</span>
[main 4f2a91c] commit criado

$ set -o pipefail; pnpm test | tail -5 && git commit
<span class="bad">3 testes falharam</span>
<span class="good">(sem commit)</span>`,
      foot: "Saída encurtada",
    },
  },
};
