import { type SandboxLanguage } from "./program-languages";

type RuntimeSmoke = { code: string; message: string };

export const RUNTIME_SMOKE: Partial<Record<SandboxLanguage, RuntimeSmoke>> = {
  bash: { code: "\n\nmissing", message: "missing: command not found" },
  csharp: {
    code: '\n\nthrow new InvalidOperationException("empty cart");',
    message: "Unhandled exception. System.InvalidOperationException: empty cart",
  },
  dart: {
    code: 'void main() {\n\n  throw StateError("empty cart");\n}',
    message: "Bad state: empty cart",
  },
  elixir: { code: '\n\nraise "empty cart"', message: "empty cart" },
  erlang: {
    code: "#!/usr/bin/env escript\nmain(_) ->\n    error(empty_cart).",
    message: "escript: exception error: empty_cart",
  },
  fsharp: {
    code: '\n\nfailwith "empty cart"',
    message: "Unhandled exception. System.Exception: empty cart",
  },
  go: { code: 'package main\n\nfunc main() { panic("empty cart") }', message: "panic: empty cart" },
  haskell: { code: '\n\nmain = error "empty cart"', message: "empty cart" },
  java: {
    code: 'class Main {\n  public static void main(String[] args) {\n    throw new IllegalStateException("empty cart");\n  }\n}',
    message: 'Exception in thread "main" java.lang.IllegalStateException: empty cart',
  },
  kotlin: {
    code: 'fun main() {\n\n  error("empty cart")\n}',
    message: 'Exception in thread "main" java.lang.IllegalStateException: empty cart',
  },
  lua: { code: '\n\nerror("empty cart")', message: "empty cart" },
  perl: { code: '\n\ndie "empty cart";', message: "empty cart" },
  ruby: { code: '\n\nraise "empty cart"', message: "empty cart (RuntimeError)" },
  rust: { code: 'fn main() {\n\n    panic!("empty cart");\n}', message: "empty cart" },
  scala: {
    code: 'object Main:\n  def main(args: Array[String]): Unit =\n    throw new IllegalStateException("empty cart")',
    message: 'Exception in thread "main" java.lang.IllegalStateException: empty cart',
  },
  swift: { code: '\n\nfatalError("empty cart")', message: "Fatal error: empty cart" },
  typescript: {
    code: 'interface Cart { items: string[] }\nconst cart: Cart = { items: [] };\nif (!cart.items.length) throw new Error("empty cart");',
    message: "Error: empty cart",
  },
};
