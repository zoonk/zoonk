import { explained } from "./activity-checks";

function runner({
  after,
  before,
  language,
  mistakeOutput = "7",
  solution,
  starter,
}: {
  after?: string;
  before?: string;
  language: string;
  mistakeOutput?: string;
  solution: string;
  starter: string;
}) {
  const program = (line: string) => [before, line, after].filter(Boolean).join("\n");

  return {
    check: explained("Four passes cost three dollars each, so multiply four by three."),
    fields: {
      editableLines: [(before?.split("\n").length ?? 0) + 1],
      expectedOutput: "12",
      language,
      mistakes: [
        {
          feedback: "Add equal prices by multiplying the price by the number of passes.",
          output: mistakeOutput,
        },
      ],
      solution: program(solution),
      starterCode: program(starter),
    },
    prompt: "Print the total cost of four passes at three dollars each.",
    template: "codeRunner",
  } as const;
}

export const sandboxCodeRunnerFixtures = [
  runner({
    after:
      "  mov ecx, 10\n  xor edx, edx\n  div ecx\n  add al, '0'\n  add dl, '0'\n  lea rsi, [rel total]\n  mov [rsi], al\n  mov [rsi + 1], dl\n  mov eax, 1\n  mov edi, 1\n  mov edx, 3\n  syscall\n  mov eax, 60\n  xor edi, edi\n  syscall",
    before:
      "section .data\n  total db '00', 10\nsection .text\nglobal _start\n_start:\n  mov eax, 4\n  mov edi, 3",
    language: "asm-x86-64-nasm",
    mistakeOutput: "07",
    solution: "  imul eax, edi",
    starter: "  add eax, edi",
  }),
  runner({
    language: "bash",
    solution: String.raw`printf '%d\n' "$((4 * 3))"`,
    starter: String.raw`printf '%d\n' "$((4 + 3))"`,
  }),
  runner({
    after: "}",
    before: "#include <stdio.h>\nint main(void) {",
    language: "c",
    solution: String.raw`    printf("%d\n", 4 * 3);`,
    starter: String.raw`    printf("%d\n", 4 + 3);`,
  }),
  runner({
    after: "    display fare-total\n    stop run.",
    before:
      "identification division.\nprogram-id. Fare.\ndata division.\nworking-storage section.\n01 fare-total pic 99.\nprocedure division.",
    language: "cobol",
    mistakeOutput: "07",
    solution: "    compute fare-total = 4 * 3",
    starter: "    compute fare-total = 4 + 3",
  }),
  runner({
    language: "common-lisp",
    solution: '(format t "~D~%" (* 4 3))',
    starter: '(format t "~D~%" (+ 4 3))',
  }),
  runner({
    after: "}",
    before: "void main() {",
    language: "dart",
    solution: "  print(4 * 3);",
    starter: "  print(4 + 3);",
  }),
  runner({ language: "elixir", solution: "IO.puts(4 * 3)", starter: "IO.puts(4 + 3)" }),
  runner({
    before: "#!/usr/bin/env escript\nmain(_) ->",
    language: "erlang",
    solution: '    io:format("~B~n", [4 * 3]).',
    starter: '    io:format("~B~n", [4 + 3]).',
  }),
  runner({
    after: "end program",
    before: "program fare",
    language: "fortran",
    solution: "  write(*, '(I0)') 4 * 3",
    starter: "  write(*, '(I0)') 4 + 3",
  }),
  runner({ language: "fsharp", solution: 'printfn "%d" (4 * 3)', starter: 'printfn "%d" (4 + 3)' }),
  runner({
    language: "haskell",
    solution: "main = print (4 * 3)",
    starter: "main = print (4 + 3)",
  }),
  runner({ language: "julia", solution: "println(4 * 3)", starter: "println(4 + 3)" }),
  runner({ language: "lua", solution: "print(4 * 3)", starter: "print(4 + 3)" }),
  runner({
    language: "ocaml",
    solution: String.raw`Printf.printf "%d\n" (4 * 3)`,
    starter: String.raw`Printf.printf "%d\n" (4 + 3)`,
  }),
  runner({ language: "octave", solution: "disp(4 * 3);", starter: "disp(4 + 3);" }),
  runner({
    after: "end.",
    before: "program Fare;\nbegin",
    language: "pascal",
    solution: "  writeln(4 * 3);",
    starter: "  writeln(4 + 3);",
  }),
  runner({
    language: "perl",
    solution: String.raw`print 4 * 3, "\n";`,
    starter: String.raw`print 4 + 3, "\n";`,
  }),
  runner({
    after: "    writeln(Total).",
    before: "main :-",
    language: "prolog",
    solution: "    Total is 4 * 3,",
    starter: "    Total is 4 + 3,",
  }),
  runner({
    language: "r",
    solution: String.raw`cat(4 * 3, "\n", sep = "")`,
    starter: String.raw`cat(4 + 3, "\n", sep = "")`,
  }),
  runner({
    after: "  }\n}",
    before: "object Main {\n  def main(args: Array[String]): Unit = {",
    language: "scala",
    solution: "    println(4 * 3)",
    starter: "    println(4 + 3)",
  }),
];
