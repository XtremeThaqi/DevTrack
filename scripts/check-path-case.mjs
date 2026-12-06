// Windows paths are case-insensitive, but webpack module IDs are not. If the shell's
// working directory uses different letter casing from the folder on disk
// (for example `documents\devtrack` instead of `Documents\devTrack`), Next.js loads
// some modules under both spellings. That bundles two React instances and the
// production prerender fails with "Cannot read properties of null (reading 'use')".
// Stop early with a clear message instead.
import { realpathSync } from "node:fs";

const cwd = process.cwd();
const canonical = realpathSync.native(cwd);

if (process.platform === "win32" && cwd !== canonical && cwd.toLowerCase() === canonical.toLowerCase()) {
  console.error(
    [
      "",
      "DevTrack: the working directory casing does not match the folder on disk.",
      `  current:  ${cwd}`,
      `  on disk:  ${canonical}`,
      "Webpack would load modules twice under both casings and the build would fail.",
      `Run: Set-Location '${canonical}'  and try again.`,
      "",
    ].join("\n"),
  );
  process.exit(1);
}
