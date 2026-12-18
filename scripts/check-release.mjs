// Run at the end of `npm run build` (on every PR and before every publish): fails if Nuty reached the live Kraken
// before its release (owner, 2026-12-18; vite.config.ts `__NUTY_ENABLED__`). Nuty's page writes a mark
// (features/nuty/page.ts, NUTY_RELEASE_MARK); if any published file has it, Nuty's code is in the build.
// Release day: remove this check from `npm run build` (package.json).

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MARK = 'nuty-not-released-yet';
const DIST = 'dist';

const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(js|html|css)$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name));

// No code found: the check would prove nothing, so it fails rather than pass silently.
if (!files.some((file) => file.endsWith('.js'))) {
  console.error(`check-release: no JavaScript found in ${DIST}/, nothing was checked.`);
  process.exit(1);
}

const leaked = files.filter((file) => readFileSync(file, 'utf8').includes(MARK));
if (leaked.length > 0) {
  console.error(`check-release: Nuty is not released yet, but its code is in the live build: ${leaked.join(', ')}`);
  process.exit(1);
}
console.log(`check-release: Nuty is not in the live build (${files.length} files checked).`);
