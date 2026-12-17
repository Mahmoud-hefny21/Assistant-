// Claude Code hooks for this repo. Usage: node .claude/hooks/hook.mjs guard|format  (hook JSON on stdin)
import { execFileSync } from "node:child_process";

const input = JSON.parse(await new Response(process.stdin).text() || "{}");
const file = input.tool_response?.filePath ?? input.tool_input?.file_path ?? "";

if (process.argv[2] === "guard") {
  // Codex edits the same working tree; ask before writing while it runs.
  let list = "";
  try {
    list = execFileSync("tasklist", ["/FI", "IMAGENAME eq codex.exe", "/NH"], { encoding: "utf8" });
  } catch {}
  if (/codex\.exe/i.test(list)) {
    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "ask",
        permissionDecisionReason: "Codex is running and edits this repo too. Stop Codex first, or approve this edit knowingly.",
      },
    }));
  }
}

if (process.argv[2] === "format" && /\.(ts|tsx|css|json)$/.test(file) && !/[\\/]generated[\\/]/.test(file)) {
  try {
    execFileSync(process.execPath, [new URL("../../node_modules/@biomejs/biome/bin/biome", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1"), "format", "--write", file], { stdio: "ignore" });
  } catch {}
}
