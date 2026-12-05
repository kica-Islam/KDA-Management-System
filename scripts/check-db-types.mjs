// Fails when the committed database types differ from types generated from the
// migrations. Used by CI (.github/workflows/ci.yml, job "Database types up to date").
//
//   node scripts/check-db-types.mjs <generated.ts> [committed.ts]
//
// Ignores line endings, blank lines at the start and end, and the
// __InternalSupabase block, whose PostgREST version depends on the server the
// types were generated from, not on the schema. In GitHub Actions the
// differences are also written as an annotation, shown on the pull request.
import { readFileSync } from "node:fs";

const [generatedPath, committedPath = "lib/supabase/database.types.ts"] = process.argv.slice(2);
if (!generatedPath) {
  console.error("Usage: node scripts/check-db-types.mjs <generated.ts> [committed.ts]");
  process.exit(2);
}

const normalise = (text) =>
  text
    .replace(/\r\n/g, "\n")
    .replace(/^\s*\/\/ Allows to automatically instantiate[^\n]*\n\s*\/\/ instead of createClient[^\n]*\n/m, "")
    .replace(/^\s*__InternalSupabase: \{\n\s*PostgrestVersion: [^\n]*\n\s*\}\n/m, "")
    .trim()
    .split("\n");

const generated = normalise(readFileSync(generatedPath, "utf8"));
const committed = normalise(readFileSync(committedPath, "utf8"));

const length = Math.max(generated.length, committed.length);
const differences = [];
for (let i = 0; i < length && differences.length < 20; i++) {
  if (generated[i] !== committed[i]) differences.push({ line: i + 1, generated: generated[i], committed: committed[i] });
}

if (differences.length === 0) {
  console.log(`Database types are up to date (${committedPath}).`);
  process.exit(0);
}

const report = [
  `${committedPath} does not match the migrations. First differences (line numbers counted without the __InternalSupabase block):`,
  ...differences.flatMap((d) => [
    `  line ${d.line}`,
    `    from migrations: ${d.generated ?? "(end of file)"}`,
    `    committed:       ${d.committed ?? "(end of file)"}`,
  ]),
].join("\n");
console.error(report);
if (process.env.GITHUB_ACTIONS === "true") {
  const escape = (text) => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  console.log(`::error title=Database types differ from the migrations::${escape(report)}`);
}
console.error(
  "\nRegenerate the types after pushing the migration to kda-dev:\n" +
    "  npx supabase gen types typescript --remote > lib/supabase/database.types.ts",
);
process.exit(1);
