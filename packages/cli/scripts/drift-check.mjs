#!/usr/bin/env node
/**
 * drift-check.mjs
 * ───────────────
 * CI-safe design drift checker using Playwright headless browser.
 * Navigates to a running app URL, injects the fiber scanner + token checker,
 * prints a coverage report, and exits non-zero if coverage < threshold.
 *
 * Usage:
 *   node scripts/drift-check.mjs [options]
 *
 * Options:
 *   --url <url>          App URL to scan (default: http://localhost:5173)
 *   --threshold <n>      Minimum DS coverage % to pass (default: 80)
 *   --routes <r1,r2>     Comma-separated routes to scan (default: /)
 *   --strict             Exit 1 on any violation (overrides --threshold)
 *   --json               Output JSON instead of human-readable text
 *   --help               Show this help
 *
 * Example (GitHub Actions):
 *   npx vite build && npx vite preview &
 *   node scripts/drift-check.mjs --url http://localhost:4173 --threshold 85
 */

import { chromium } from 'playwright'
import { readFileSync, existsSync } from 'fs'
import { resolve, dirname, join } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { createRequire } from 'module'
import { execSync } from 'child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

// ─── CLI args ────────────────────────────────────────────────────────────────

const args = process.argv.slice(2)
const get = (flag) => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : null }
const has = (flag) => args.includes(flag)

if (has('--help')) {
  console.log(`
  drift-check — Design Drift CI checker

  Usage: node scripts/drift-check.mjs [options]

  Options:
    --url <url>        App URL to scan (default: http://localhost:5173)
    --threshold <n>    Minimum DS coverage % to pass (default: 80)
    --routes <list>    Comma-separated routes, e.g. /,/tenants (default: /)
    --strict           Fail on any gap or drift violation
    --json             Output machine-readable JSON
    --storage-state <file>
                       Playwright storage state (cookies + localStorage) to scan
                       signed in. Save one with: npx playwright codegen --save-storage=<file>
    --viewport <list>  Comma-separated WxH sizes, each route scanned at each,
                       e.g. 1440x900,390x844 (default: 1280x720)
    --settle <ms>      Wait after network idle before scanning (default: 500)
    --help             Show this help
  `)
  process.exit(0)
}

const BASE_URL  = get('--url')       ?? 'http://localhost:5173'
const THRESHOLD = parseInt(get('--threshold') ?? '80', 10)
const ROUTES    = (get('--routes') ?? '/').split(',').map(r => r.trim())
const STRICT    = has('--strict')
const JSON_OUT  = has('--json')
const STORAGE_STATE = get('--storage-state')
const SETTLE_MS = parseInt(get('--settle') ?? '500', 10)
const VIEWPORTS = (get('--viewport') ?? '1280x720').split(',').map(v => {
  const m = v.trim().match(/^(\d+)x(\d+)$/)
  if (!m) {
    console.error(`Invalid --viewport "${v}". Use WxH, e.g. 390x844.`)
    process.exit(1)
  }
  return { label: v.trim(), width: Number(m[1]), height: Number(m[2]) }
})
if (STORAGE_STATE && !existsSync(STORAGE_STATE)) {
  console.error(`--storage-state file not found: ${STORAGE_STATE}`)
  process.exit(1)
}

// ─── Load config for component list ──────────────────────────────────────────

let DS_COMPONENTS_LIST = []

// Check drift.config.ts (created by npx catchdrift init) first,
// then fall back to the legacy src/ds-coverage/config.ts path.
const cwd = process.cwd()
const configCandidates = [
  resolve(cwd, 'drift.config.ts'),
  resolve(cwd, 'src/ds-coverage/config.ts'),
  resolve(ROOT, 'src/ds-coverage/config.ts'),
]
const configPath = configCandidates.find(p => existsSync(p))

if (configPath) {
  const src = readFileSync(configPath, 'utf8')
  // Find the components: { ... } block by tracking brace depth
  const compStart = src.indexOf('components:')
  if (compStart !== -1) {
    const braceOpen = src.indexOf('{', compStart)
    let depth = 0
    let end = braceOpen
    for (let i = braceOpen; i < src.length; i++) {
      if (src[i] === '{') depth++
      else if (src[i] === '}') { depth--; if (depth === 0) { end = i; break } }
    }
    const block = src.slice(braceOpen + 1, end)
    // Match PascalCase keys at any indent level: "  Button:" or "    Button:"
    const matches = block.match(/^\s+([A-Z]\w*)\s*:/gm) ?? []
    DS_COMPONENTS_LIST = matches.map(m => m.trim().replace(/\s*:.*/, ''))
  }
}

// Names that are neither DS nor app UI, left out of the count entirely:
// `ignore` lists them by hand (framework internals); `ignorePackages` names
// libraries (icons, routing, animation) whose export and display names are
// read from the project's own install at scan time.
const IGNORE_LIST = []
if (configPath) {
  const src = readFileSync(configPath, 'utf8')
  const listAt = key => {
    const m = src.match(new RegExp(`(?<![\\w])${key}\\s*:\\s*\\[([\\s\\S]*?)\\]`))
    return m ? [...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map(x => x[1]) : []
  }
  IGNORE_LIST.push(...listAt('ignore'), ...(await exportedNames(listAt('ignorePackages'))))
}

/** Export names and component display names of each package, resolved from the project. */
async function exportedNames(packages) {
  const require = createRequire(join(cwd, 'package.json'))
  const names = new Set()
  // PascalCase, or a one-letter icon like X; never a SCREAMING_CASE constant.
  const add = n => { if (typeof n === 'string' && /^[A-Z]/.test(n) && (n.length === 1 || /[a-z]/.test(n))) names.add(n) }
  for (const pkg of packages) {
    let mod
    try {
      mod = await import(pathToFileURL(require.resolve(pkg)).href)
    } catch (err) {
      console.warn(`⚠  Could not load ignorePackages entry ${pkg}: ${err.message}`)
      continue
    }
    // A CommonJS package arrives as { default: exports }: read both layers.
    const layers = { ...(mod.default && typeof mod.default === 'object' ? mod.default : {}), ...mod }
    for (const [key, value] of Object.entries(layers)) {
      add(key)
      for (const v of [value, value?.default]) {
        if (!v || (typeof v !== 'function' && typeof v !== 'object')) continue
        add(v.displayName); add(v.name); add(v.render?.displayName); add(v.render?.name)
      }
    }
  }
  return [...names].filter(n => !DS_COMPONENTS_LIST.includes(n))
}

if (DS_COMPONENTS_LIST.length === 0) {
  console.warn('⚠  No components found in drift.config.ts — coverage will show 0%.')
  console.warn('   Run: npx catchdrift sync  to auto-populate from your DS package.')
  console.warn()
}

// ─── Serialisable scanner (injected into the page via page.evaluate) ──────────
// Must be a self-contained string — no imports, no closures over Node vars.

const DS_SET_JSON = JSON.stringify(DS_COMPONENTS_LIST)
const IGNORE_SET_JSON = JSON.stringify(IGNORE_LIST)

const INJECTED_SCANNER = `
(function() {
  const DS_COMPONENTS = new Set(${DS_SET_JSON});
  const IGNORED = new Set(${IGNORE_SET_JSON});

  // React internals to skip
  const REACT_INTERNALS = new Set([
    'StrictMode','Suspense','SuspenseList','Fragment','Profiler',
    'ConcurrentMode','ContextConsumer','ContextProvider',
    'ForwardRef','Memo','LazyComponent',
  ]);
  function resolveName(fiber) {
    const type = fiber.type;
    if (!type || typeof type === 'string') return null;
    const name = type.displayName || type.name ||
      (typeof type === 'object' && (type.render?.displayName ?? type.render?.name)) || '';
    if (!name) return null;
    if (name.startsWith('_')) return null;
    const first = name.charCodeAt(0);
    if (first < 65 || first > 90) return null;
    if (REACT_INTERNALS.has(name)) return null;
    if (IGNORED.has(name)) return null;
    if (name.includes('Provider') || name.includes('Consumer')) return null;
    return name;
  }

  function findFiberOnElement(el) {
    const props = Object.getOwnPropertyNames(el);
    for (const key of props) {
      if (key.startsWith('__reactFiber') || key.startsWith('__reactInternalInstance')) {
        const fiber = el[key];
        if (fiber) return fiber;
      }
    }
    return null;
  }

  function walkToRoot(fiber) {
    let f = fiber;
    while (f.return) f = f.return;
    return f;
  }

  function walkDown(rootFiber) {
    const stack = [rootFiber];
    const out = [];
    while (stack.length > 0) {
      const fiber = stack.pop();
      if (!fiber) continue;
      const name = resolveName(fiber);
      if (name) {
        out.push({ name, inDS: DS_COMPONENTS.has(name) });
        if (DS_COMPONENTS.has(name)) {
          if (fiber.sibling) stack.push(fiber.sibling);
          continue;
        }
      }
      if (fiber.sibling) stack.push(fiber.sibling);
      if (fiber.child)   stack.push(fiber.child);
    }
    return out;
  }

  // Find root fiber
  let startFiber = null;
  const rootEl = document.getElementById('root');
  if (rootEl) {
    startFiber = findFiberOnElement(rootEl);
    if (!startFiber) {
      for (const el of Array.from(rootEl.querySelectorAll('*')).slice(0, 50)) {
        startFiber = findFiberOnElement(el);
        if (startFiber) break;
      }
    }
  }
  if (!startFiber) {
    for (const el of Array.from(document.querySelectorAll('div,main,nav,header')).slice(0, 30)) {
      startFiber = findFiberOnElement(el);
      if (startFiber) break;
    }
  }
  if (!startFiber) return { error: 'Could not find React fiber root' };

  const rootFiber = walkToRoot(startFiber);
  const components = walkDown(rootFiber);

  // Count
  const total = components.length;
  const ds    = components.filter(c => c.inDS).length;
  const gaps  = components.filter(c => !c.inDS);
  const pct   = total ? Math.round((ds / total) * 100) : 0;

  // Gap frequency map
  const gapMap = {};
  gaps.forEach(c => { gapMap[c.name] = (gapMap[c.name] || 0) + 1; });

  // Token violations (inline hardcoded colors)
  const HEX_RE  = /#[0-9a-fA-F]{3,8}\\b/;
  const RGB_RE  = /rgba?\\s*\\(/i;
  const COLOR_PROPS = new Set([
    'color','background','background-color','backgroundColor',
    'border-color','borderColor',
  ]);
  const tally = {};
  document.querySelectorAll('[style]').forEach(el => {
    const style = el.style;
    for (let i = 0; i < style.length; i++) {
      const prop = style[i];
      if (!COLOR_PROPS.has(prop)) continue;
      const value = style.getPropertyValue(prop).trim();
      if (!value || value.startsWith('var(')) continue;
      if (!HEX_RE.test(value) && !RGB_RE.test(value)) continue;
      const key = prop + '||' + value;
      tally[key] = (tally[key] || 0) + 1;
    }
  });
  const tokenViolations = Object.entries(tally)
    .map(([key, count]) => { const [prop, value] = key.split('||'); return { prop, value, count }; })
    .sort((a, b) => b.count - a.count);

  return { pct, total, ds, gapMap, tokenViolations };
})()
`

// ─── Report formatter ─────────────────────────────────────────────────────────

function formatReport(route, result) {
  const lines = []
  const { pct, total, ds, gapMap, tokenViolations, error } = result

  if (error) {
    lines.push(`  ❌ ${route} — ${error}`)
    return lines.join('\n')
  }

  const icon = pct >= THRESHOLD ? '✅' : '⚠️ '
  lines.push(`  ${icon} ${route} — ${pct}% DS coverage (${ds}/${total} components)`)

  if (Object.keys(gapMap).length > 0) {
    lines.push('     Gaps:')
    Object.entries(gapMap).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([name, count]) => {
      lines.push(`       • ${name} ×${count}`)
    })
  }

  if (tokenViolations.length > 0) {
    lines.push(`     Token violations: ${tokenViolations.length} hardcoded colors`)
    tokenViolations.slice(0, 5).forEach(v => {
      lines.push(`       • ${v.prop}: ${v.value} (×${v.count})`)
    })
  }

  return lines.join('\n')
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function run() {
  // Auto-install Playwright's chromium browser if not present
  let browser
  try {
    browser = await chromium.launch({ headless: true })
  } catch (err) {
    if (err.message.includes("Executable doesn't exist") || err.message.includes('browserType.launch')) {
      console.log('Installing Playwright browser (one-time setup)...')
      try {
        execSync('npx playwright install chromium', { stdio: 'inherit' })
        browser = await chromium.launch({ headless: true })
      } catch {
        console.error('Failed to install Playwright browser.')
        console.error('Run manually: npx playwright install chromium')
        process.exit(1)
      }
    } else {
      throw err
    }
  }
  const allResults = []
  let passed = true

  if (!JSON_OUT) {
    console.log(`\n🔍 Drift CI Check`)
    console.log(`   URL:       ${BASE_URL}`)
    console.log(`   Routes:    ${ROUTES.join(', ')}`)
    console.log(`   Viewports: ${VIEWPORTS.map(v => v.label).join(', ')}`)
    if (STORAGE_STATE) console.log(`   Signed in: ${STORAGE_STATE}`)
    console.log(`   Threshold: ${THRESHOLD}%`)
    console.log(`   DS components in manifest: ${DS_COMPONENTS_LIST.length}`)
    console.log()
  }

  // One context for the whole run: apps that rotate their refresh token on
  // use would sign a second context out with the first one's stale cookie.
  const context = await browser.newContext(STORAGE_STATE ? { storageState: STORAGE_STATE } : {})
  const page = await context.newPage()
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    for (const route of ROUTES) {
      const url = `${BASE_URL}${route}`
      try {
        await page.goto(url, { waitUntil: 'load', timeout: 60_000 })
      // Best effort: a page that polls never goes idle, and still renders.
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
        // Give React a moment to finish rendering
        await page.waitForTimeout(SETTLE_MS)

        const result = await page.evaluate(INJECTED_SCANNER)
        allResults.push({ route, viewport: viewport.label, ...result })

        if (!JSON_OUT) {
          console.log(formatReport(VIEWPORTS.length > 1 ? `${route} @ ${viewport.label}` : route, result))
        }

        if (result.error) {
          passed = false
        } else if (STRICT && (Object.keys(result.gapMap ?? {}).length > 0 || result.tokenViolations?.length > 0)) {
          passed = false
        } else if (result.pct < THRESHOLD) {
          passed = false
        }
      } catch (err) {
        allResults.push({ route, viewport: viewport.label, error: String(err) })
        if (!JSON_OUT) console.log(`  ❌ ${route} — ${err.message}`)
        passed = false
      }
    }
  }
  await context.close()

  await browser.close()

  if (JSON_OUT) {
    console.log(JSON.stringify({ threshold: THRESHOLD, passed, routes: allResults }, null, 2))
  } else {
    console.log()
    if (passed) {
      console.log('✅ Drift check passed.\n')
    } else {
      console.log(`❌ Drift check failed — coverage below ${THRESHOLD}% or violations found.\n`)
    }
  }

  process.exit(passed ? 0 : 1)
}

run().catch(err => {
  console.error('Fatal:', err)
  process.exit(1)
})
