#!/usr/bin/env node
/**
 * drift-sync
 * ─────────────────────────────────────────────────────────────────────────────
 * Scans your codebase for import statements from your DS package(s) and
 * auto-populates config.components — so you never have to register components
 * manually.
 *
 * How it works:
 *   1. Reads `dsPackages` from src/ds-coverage/config.ts
 *   2. Walks src/ looking for `import { Button, Modal } from '@your/package'`
 *   3. Collects every PascalCase name (React components)
 *   4. Writes them into the `components: {}` block in config.ts
 *
 * Run this whenever you add or remove components from your DS package:
 *   npm run drift-sync
 *
 * The generated storyPath values are best-guess slugs. If you have a Storybook
 * site, update them to point to real story IDs — or leave them blank and Drift
 * will skip the "Open in Storybook" link for that component.
 */

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'fs'
import { join, resolve } from 'path'
import { fileURLToPath } from 'url'

const __dir = fileURLToPath(new URL('.', import.meta.url))
const ROOT  = resolve(__dir, '..')

// ─── Read config ─────────────────────────────────────────────────────────────

// Check drift.config.ts at cwd first (created by npx catchdrift init),
// then fall back to the legacy monorepo path.
const cwd = process.cwd()
const configCandidates = [
  join(cwd, 'drift.config.ts'),
  join(cwd, 'src/ds-coverage/config.ts'),
  join(ROOT, 'src/ds-coverage/config.ts'),
]
const configPath = configCandidates.find(p => existsSync(p))
let configSrc

if (!configPath) {
  console.error('[drift-sync] No drift.config.ts found. Run `npx catchdrift init` first.')
  process.exit(1)
}

try {
  configSrc = readFileSync(configPath, 'utf8')
} catch {
  console.error(`[drift-sync] Could not read ${configPath}`)
  process.exit(1)
}

// Extract dsPackages array from config source
const pkgMatch = configSrc.match(/dsPackages\s*:\s*\[([\s\S]*?)\]/)
const dsPackages = pkgMatch
  ? [...pkgMatch[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map(m => m[1])
  : []

// dsPaths: folders, relative to the project, that ARE the design system
// (e.g. a shadcn-style `components/ui`). Every PascalCase runtime export in
// them is a DS component, whether or not the app imports it yet.
const pathsMatch = configSrc.match(/dsPaths\s*:\s*\[([\s\S]*?)\]/)
const dsPaths = pathsMatch
  ? [...pathsMatch[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map(m => m[1])
  : []

if (dsPackages.length === 0 && dsPaths.length === 0) {
  // Check if the user has a Figma or Storybook setup instead
  const hasFigma = configSrc.includes('figmaFileKey') || configSrc.includes('figmaFiles')
  const hasStorybook = configSrc.includes('storybookUrl')

  if (hasFigma || hasStorybook) {
    console.log(`
[drift-sync] Your DS is connected via ${[hasFigma && 'Figma', hasStorybook && 'Storybook'].filter(Boolean).join(' + ')}, not an npm package.

To populate your component registry:
${hasFigma   ? '  Figma:     open Claude Code and run /drift-sync figma' : ''}
${hasStorybook ? '  Storybook: make sure Storybook is running, then re-run npx catchdrift sync --storybook' : ''}

catchdrift sync (this command) is for scanning imports from a DS npm package.
To use it, add dsPackages to drift.config.ts:

  dsPackages: ['@your/component-library'],
`.trim())
  } else {
    console.log(`
[drift-sync] No dsPackages found in drift.config.ts.

Add this to drift.config.ts:

  dsPackages: ['@your/component-library'],

Then run npx catchdrift sync again.
`.trim())
  }
  process.exit(0)
}

console.log(`[drift-sync] Looking for components imported from: ${dsPackages.join(', ')}`)

// ─── Walk source files ────────────────────────────────────────────────────────

function walk(dir, files = []) {
  let entries
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return files }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'dist', 'build', '.next', 'out'].includes(entry.name)) continue
      walk(full, files)
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      // Skip stories, tests, and the config itself
      if (entry.name.includes('.stories.') || entry.name.includes('.test.') || entry.name.includes('.spec.')) continue
      if (full === configPath) continue
      files.push(full)
    }
  }
  return files
}

// The project being synced, not this package: walk its src/ when it has one,
// else the whole project (Next.js apps often have app/ and components/ at the root).
const srcDir = existsSync(join(cwd, 'src')) ? join(cwd, 'src') : cwd
const files  = dsPackages.length > 0 ? walk(srcDir) : []

console.log(`[drift-sync] Scanning ${files.length} source files…`)

// ─── Extract component names from imports ─────────────────────────────────────

const found = new Map() // name → Set of files it appears in

for (const file of files) {
  let src
  try { src = readFileSync(file, 'utf8') } catch { continue }

  for (const pkg of dsPackages) {
    // Escape special regex chars in package name (e.g. dots in paths)
    const escaped = pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // Match: import { Button, Modal as Foo, type X } from 'pkg' or 'pkg/button'
    const importRe = new RegExp(
      `import\\s+(?:type\\s+)?\\{([^}]+)\\}\\s+from\\s+['"\`]${escaped}(?:/[^'"\`]*)?['"\`]`,
      'g'
    )
    for (const match of src.matchAll(importRe)) {
      const names = match[1]
        .split(',')
        .map(s => {
          // "type Button" → skip type-only imports
          if (/^\s*type\s+/.test(s)) return null
          // "Button as Btn" → take the local alias (Btn)
          const asPart = s.match(/\bas\s+(\w+)/)
          return asPart ? asPart[1].trim() : s.trim()
        })
        .filter(n => n && /^[A-Z]/.test(n)) // only PascalCase = React components

      for (const name of names) {
        if (!found.has(name)) found.set(name, new Set())
        found.get(name).add(file.replace(ROOT + '/', ''))
      }
    }
  }
}

// ─── Harvest exports from local DS folders ───────────────────────────────────

for (const dsPath of dsPaths) {
  const dir = resolve(cwd, dsPath)
  if (!existsSync(dir)) {
    console.warn(`[drift-sync] dsPaths entry not found: ${dsPath}`)
    continue
  }
  for (const file of walk(dir)) {
    let src
    try { src = readFileSync(file, 'utf8') } catch { continue }
    for (const name of runtimeExports(src)) {
      if (!found.has(name)) found.set(name, new Set())
      found.get(name).add(file.replace(cwd + '/', ''))
    }
  }
}

/** PascalCase value exports: functions, classes, consts and export lists, never types. */
function runtimeExports(src) {
  const names = new Set()
  for (const m of src.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Z]\w*)/g)) {
    names.add(m[1])
  }
  for (const m of src.matchAll(/export\s+\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      if (/^\s*type\s+/.test(part)) continue
      const alias = part.match(/\bas\s+(\w+)/)
      const name = (alias ? alias[1] : part).trim()
      if (/^[A-Z]/.test(name)) names.add(name)
    }
  }
  // Drop SCREAMING_CASE constants: a component name has a lower-case letter.
  return [...names].filter(n => /[a-z]/.test(n))
}

if (found.size === 0) {
  console.log(`
[drift-sync] No components found.

Check that your dsPackages value matches exactly what appears in your imports:
  import { Button } from '@acme/ui'  →  dsPackages: ['@acme/ui']
  import { Button } from '../components'  →  dsPackages: ['../components']
  `.trim())
  process.exit(0)
}

const sortedNames = [...found.keys()].sort()
console.log(`[drift-sync] Found ${sortedNames.length} components: ${sortedNames.join(', ')}`)

// ─── Build the new components block ──────────────────────────────────────────

// Preserve any existing storyPath / figmaLink values the user has set
const existingPaths = {}
for (const [, entry, id] of configSrc.matchAll(/(\w+)\s*:\s*\{[^}]*storyPath\s*:\s*['"`]([^'"`]+)['"`]/g)) {
  existingPaths[entry] = id
}

const compLines = sortedNames
  .map(name => {
    const existing = existingPaths[name]
    const storyPath = existing
      ? `storyPath: '${existing}'`
      : null
    const meta = storyPath ? `{ ${storyPath} }` : '{}'
    return `    ${name}: ${meta},`
  })
  .join('\n')

const newBlock = `  components: {\n    // Auto-generated by drift-sync — run npm run drift-sync to refresh\n${compLines}\n  },`

// Replace the existing components block, found by brace depth: a lazy regex
// stops at the last entry's `{},` and leaves the old closing brace behind.
const updated = replaceComponentsBlock(configSrc, newBlock.trimStart())

function replaceComponentsBlock(src, block) {
  const start = src.search(/components\s*:\s*\{/)
  if (start === -1) return src
  const open = src.indexOf('{', start)
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) {
      const end = src[i + 1] === ',' ? i + 2 : i + 1
      return src.slice(0, start) + block + src.slice(end)
    }
  }
  return src
}

if (updated === configSrc) {
  console.warn('[drift-sync] Could not locate the components block in drift.config.ts. Make sure it ends with `},` on its own line.')
  process.exit(1)
}

writeFileSync(configPath, updated, 'utf8')

console.log(`
[drift-sync] Done. Updated ${configPath.replace(cwd + '/', '')} with ${sortedNames.length} components.

Next steps:
  • If you have a Storybook site, add storyPath values to get "Open in Storybook" links
  • Run npm run dev and press D to see your coverage score
  • Run npm run drift-check to test your CI threshold
`.trim())
