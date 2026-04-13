/**
 * BootstrapWizard — 4-step wizard for teams with no existing design system
 *
 * Steps:
 *   pick    — Choose a foundation (MUI, Shadcn, Ant Design, Chakra, Radix, Primer)
 *   preview — Visual card: live preview link, docs link, Figma community link, component chips
 *   tokens  — Brand color picker, corner style, font selection, Figma scaffold toggle
 *   output  — drift.config.ts + CLAUDE.md + Figma MCP prompt (tabbed, each copyable)
 *
 * Industry gap this fills: no tool lets you pick MUI/Shadcn, see it visually,
 * customize brand tokens, and get a ready drift.config.ts + Figma library scaffold
 * in one flow. v0/Bolt scaffold code but drop it in a black hole — no DS registry,
 * no coverage, no Figma. This changes that.
 */

import React, { useState } from 'react'
import { FIGMA_TOKEN_KEY } from './manifest'

type BWStep = 'pick' | 'preview' | 'tokens' | 'output'
type BorderRadius = 'sharp' | 'rounded' | 'pill'
type FontChoice = 'inter' | 'system' | 'custom'

// ─── Colors (mirrors SetupWizard pattern exactly) ────────────────────────────

function makeColors(theme: 'dark' | 'light') {
  if (theme === 'light') {
    return {
      bg:      'rgba(253,250,245,0.98)',
      surface: '#f5f0e8',
      border:  'rgba(120,90,40,0.13)',
      text:    '#1a1207',
      muted:   '#7a6a55',
      blue:    '#2563eb',
      green:   '#16a34a',
      orange:  '#d97706',
      red:     '#dc2626',
      purple:  '#7c3aed',
    }
  }
  return {
    bg:      '#09090f',
    surface: '#0f0f18',
    border:  '#1e1e2e',
    text:    '#eeeef4',
    muted:   '#6b6b82',
    blue:    '#4f8ef7',
    green:   '#34d399',
    orange:  '#f59e0b',
    red:     '#ef4444',
    purple:  '#a855f7',
  }
}

// ─── Foundation data ──────────────────────────────────────────────────────────

interface DSFoundation {
  id: string
  name: string
  tagline: string
  color: string
  npmPackage: string
  installCmd: string
  docsUrl: string
  previewUrl: string
  figmaCommunityUrl: string
  components: string[]
}

const DS_FOUNDATIONS: DSFoundation[] = [
  {
    id: 'shadcn',
    name: 'shadcn/ui',
    tagline: 'Copy-paste components built on Radix + Tailwind',
    color: '#18181b',
    npmPackage: '@radix-ui/react-dialog',
    installCmd: 'npx shadcn@latest init',
    docsUrl: 'https://ui.shadcn.com',
    previewUrl: 'https://ui.shadcn.com/examples/dashboard',
    figmaCommunityUrl: 'https://www.figma.com/community/file/1203061493325953101',
    components: [
      'Button','Input','Label','Select','Checkbox','RadioGroup','Switch','Slider',
      'Textarea','Badge','Avatar','Card','Dialog','Drawer','Sheet','Popover',
      'Tooltip','DropdownMenu','NavigationMenu','Tabs','Accordion','Alert',
      'AlertDialog','Progress','Skeleton','Separator','ScrollArea','Table',
      'Calendar','Command','Combobox',
    ],
  },
  {
    id: 'mui',
    name: 'Material UI',
    tagline: 'Google Material Design — battle-tested, huge ecosystem',
    color: '#0081cb',
    npmPackage: '@mui/material',
    installCmd: 'npm install @mui/material @emotion/react @emotion/styled',
    docsUrl: 'https://mui.com/material-ui/',
    previewUrl: 'https://mui.com/material-ui/getting-started/templates/',
    figmaCommunityUrl: 'https://www.figma.com/community/file/912837788133073438',
    components: [
      'Button','IconButton','TextField','Select','Autocomplete','Checkbox',
      'Radio','Switch','Slider','Rating','Badge','Avatar','Chip','Alert',
      'Snackbar','CircularProgress','LinearProgress','Skeleton','Card',
      'Paper','AppBar','Toolbar','Drawer','Dialog','Menu','MenuItem',
      'Tabs','Tab','Accordion','Table','TableHead','TableRow','TableCell',
      'Pagination','Breadcrumbs','Divider','List','ListItem','Tooltip',
    ],
  },
  {
    id: 'antd',
    name: 'Ant Design',
    tagline: 'Enterprise-grade — rich components, strong design language',
    color: '#1677ff',
    npmPackage: 'antd',
    installCmd: 'npm install antd',
    docsUrl: 'https://ant.design/components/overview/',
    previewUrl: 'https://ant.design/components/overview',
    figmaCommunityUrl: 'https://www.figma.com/community/file/831698976089873405',
    components: [
      'Button','Input','Select','Checkbox','Radio','Switch','Slider','Rate',
      'DatePicker','TimePicker','Upload','Form','Table','List','Card',
      'Descriptions','Statistic','Badge','Tag','Avatar','Alert','Modal',
      'Drawer','Popover','Tooltip','Dropdown','Menu','Tabs','Breadcrumb',
      'Steps','Tree','Pagination','Skeleton','Spin','Progress','Timeline',
    ],
  },
  {
    id: 'chakra',
    name: 'Chakra UI',
    tagline: 'Accessible, composable — great developer experience',
    color: '#319795',
    npmPackage: '@chakra-ui/react',
    installCmd: 'npm install @chakra-ui/react @emotion/react @emotion/styled framer-motion',
    docsUrl: 'https://chakra-ui.com/docs/components',
    previewUrl: 'https://chakra-ui.com/docs/components',
    figmaCommunityUrl: 'https://www.figma.com/community/file/971408767935838825',
    components: [
      'Button','IconButton','Input','Select','Checkbox','Radio','Switch',
      'Slider','Textarea','NumberInput','Badge','Tag','Avatar','Alert',
      'Toast','Progress','Spinner','Skeleton','Card','Modal','Drawer',
      'Popover','Tooltip','Menu','Tabs','Accordion','Table','Divider',
      'Stack','HStack','VStack','SimpleGrid','Box','Text','Heading',
    ],
  },
  {
    id: 'radix',
    name: 'Radix Themes',
    tagline: 'Headless primitives with an opinionated theme layer',
    color: '#6e56cf',
    npmPackage: '@radix-ui/themes',
    installCmd: 'npm install @radix-ui/themes',
    docsUrl: 'https://www.radix-ui.com/themes/docs/overview/getting-started',
    previewUrl: 'https://www.radix-ui.com/themes/playground',
    figmaCommunityUrl: 'https://www.figma.com/community/file/1280797255537873977',
    components: [
      'Button','IconButton','TextField','TextArea','Select','Checkbox','RadioGroup',
      'Switch','Slider','Badge','Avatar','AlertDialog','Dialog','Popover',
      'HoverCard','Tooltip','DropdownMenu','ContextMenu','NavigationMenu',
      'Tabs','Table','Card','Callout','Progress','Spinner',
      'Skeleton','Separator','ScrollArea','Text','Heading','Code','Link',
    ],
  },
  {
    id: 'primer',
    name: 'Primer (GitHub)',
    tagline: "GitHub's design system — clean, minimal, production-grade",
    color: '#0969da',
    npmPackage: '@primer/react',
    installCmd: 'npm install @primer/react styled-components',
    docsUrl: 'https://primer.style/components',
    previewUrl: 'https://primer.style/components',
    figmaCommunityUrl: 'https://www.figma.com/community/file/1218479235546982331',
    components: [
      'Button','IconButton','TextInput','Textarea','Select','Checkbox','Radio',
      'ToggleSwitch','ActionMenu','ActionList','ActionBar','Avatar','AvatarStack',
      'Label','CounterLabel','StateLabel','Token','Autocomplete','NavList',
      'UnderlineNav','TreeView','DataTable','Dialog','Popover','Tooltip',
      'Flash','Banner','ProgressBar','Spinner','Skeleton','Blankslate',
      'PageLayout','Box','Text','Heading','Link',
    ],
  },
]

// ─── Scaffold generation ──────────────────────────────────────────────────────

function buildBootstrapConfig(f: DSFoundation, primaryColor: string): string {
  const componentEntries = f.components.slice(0, 6).map(c => `    ${c}: {},`).join('\n')
  return `import type { DesignDriftConfig } from './ds-coverage/types'

const config: DesignDriftConfig = {
  // Drift auto-discovers components from this package via drift-sync
  dsPackages: ['${f.npmPackage}'],
  storybookUrl: 'http://localhost:6006',
  threshold: 80,
  components: {
${componentEntries}
    // ... ${f.components.length - 6} more — run: npm run drift-sync
  },
}

// Foundation: ${f.name} — ${f.docsUrl}
// Brand color: ${primaryColor}
// Install:     ${f.installCmd}

export default config`
}

function buildBootstrapClaudeMd(f: DSFoundation, primaryColor: string): string {
  const rows = f.components.map(c => `| \`${c}\` | \`${f.npmPackage}\` |`).join('\n')
  return `# Design System Rules
# Foundation: ${f.name}

## Source of truth
- **Component library:** ${f.docsUrl}
- **Live preview:** ${f.previewUrl}
- **Storybook:** http://localhost:6006
- **Brand primary color:** ${primaryColor}

## The #1 rule: never invent UI from scratch
If a task requires a component not in the list below, check ${f.docsUrl} first.
It may already exist. If it doesn't:
\`\`\`
⚠️  Missing component: [ComponentName]
Not in ${f.name} — needs to be designed and added to the DS.
Add it as an approved gap in drift.config.ts while it's being built.
\`\`\`

## Available components (always check here first)

| Component | Package |
|---|---|
${rows}

## Style rules
- **Colors:** \`var(--ds-color-*)\` only — never hardcode hex, rgb, or hsl
- **Spacing:** \`var(--ds-spacing-*)\` — never hardcode px for margin/padding
- **No CSS files or modules** — use the component's prop API or inline styles
- **No new dependencies** without explicit approval
- **Brand primary:** ${primaryColor}

## Install
\`\`\`bash
${f.installCmd}
\`\`\`
Then populate components: \`npm run drift-sync\`

## Drift coverage
- **Threshold:** 80% — CI fails below this
- **Local check:** \`npm run drift-check\`
- **CI:** GitHub Actions runs automatically on every PR (see .github/workflows/drift-check.yml)
`
}

function buildFigmaMcpPrompt(
  f: DSFoundation,
  primaryColor: string,
  borderRadius: BorderRadius,
  font: string,
  figmaFileKey: string,
): string {
  const radiusPx = borderRadius === 'sharp' ? 0 : borderRadius === 'rounded' ? 6 : 12
  const fileKeyLine = figmaFileKey
    ? `File key: ${figmaFileKey}`
    : `File key: (paste your Figma file key — found in the URL: figma.com/design/THIS_PART/...)`
  const componentList = f.components.join(', ')

  return `Using the Figma MCP, create a component library page in my Figma file.

${fileKeyLine}
Create a new page named: "🎨 ${f.name} Library"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND TOKEN OVERRIDES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Primary color:  ${primaryColor}
Border radius:  ${radiusPx}px (${borderRadius} style)
Font family:    ${font}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
COMPONENTS TO CREATE (${f.components.length} total)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${componentList}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
INSTRUCTIONS FOR EACH COMPONENT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. Name each component frame EXACTLY as listed (React display name — e.g. "Button" not "button")
2. Create variants: default, hover, disabled, and any major visual variants (e.g. primary/secondary for Button)
3. Apply the brand token overrides above for all colors and radius values
4. Group components into labelled sections:
   • Form Controls (Input, Select, Checkbox, Radio, Switch, Slider, Textarea…)
   • Actions (Button, IconButton, DropdownMenu…)
   • Feedback (Alert, Toast, Progress, Spinner, Skeleton…)
   • Navigation (Tabs, NavigationMenu, Breadcrumbs…)
   • Data Display (Table, Card, Badge, Avatar, Tag…)
   • Layout (Separator, ScrollArea, Stack…)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TOKEN NAMING — use these variable names
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
These names match what Drift's token checker looks for:
  --ds-color-primary        → ${primaryColor}
  --ds-color-primary-hover  → (darken by 10%)
  --ds-color-danger         → #ef4444
  --ds-color-warning        → #f59e0b
  --ds-color-success        → #22c55e
  --ds-color-neutral-*      → grey scale (100–900)
  --ds-spacing-1            → 4px
  --ds-spacing-2            → 8px
  --ds-spacing-3            → 12px
  --ds-spacing-4            → 16px (and so on, 4px grid)
  --ds-border-radius-sm     → ${radiusPx}px
  --ds-border-radius-md     → ${Math.round(radiusPx * 1.5)}px
  --ds-border-radius-lg     → ${radiusPx * 2}px
  --ds-font-sans            → ${font}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
AFTER COMPLETING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Report back:
- The Figma page URL
- Total components created
- Any components skipped and why

Reference docs: ${f.docsUrl}
Figma community template (visual reference): ${f.figmaCommunityUrl}
`
}

// ─── BootstrapWizard component ────────────────────────────────────────────────

export interface BootstrapWizardProps {
  onDone: (configSnippet: string) => void
  onBack: () => void
  onClose?: () => void
  theme?: 'dark' | 'light'
}

export function BootstrapWizard({ onDone, onBack, onClose, theme = 'dark' }: BootstrapWizardProps) {
  const C = makeColors(theme)
  const [step, setStep]               = useState<BWStep>('pick')
  const [foundation, setFoundation]   = useState<DSFoundation | null>(null)
  const [primaryColor, setPrimaryColor] = useState('#2563eb')
  const [borderRadius, setBorderRadius] = useState<BorderRadius>('rounded')
  const [fontChoice, setFontChoice]   = useState<FontChoice>('inter')
  const [customFont, setCustomFont]   = useState('')
  const [figmaFileKey, setFigmaFileKey] = useState('')
  const [includeFigma, setIncludeFigma] = useState(false)
  const [outputTab, setOutputTab]     = useState<'config' | 'claude' | 'figma'>('config')
  const [copied, setCopied]           = useState<'config' | 'claude' | 'figma' | null>(null)

  const hasFigmaToken = typeof localStorage !== 'undefined' && !!localStorage.getItem(FIGMA_TOKEN_KEY)
  const fontValue = fontChoice === 'custom'
    ? customFont || 'Inter, system-ui, sans-serif'
    : fontChoice === 'system'
      ? 'system-ui, -apple-system, sans-serif'
      : 'Inter, system-ui, sans-serif'

  // ─── Shared UI helpers ────────────────────────────────────────────────────

  const panelStyle: React.CSSProperties = {
    flex: 1, display: 'flex', flexDirection: 'column',
    fontFamily: 'Inter, system-ui, sans-serif', color: C.text,
    background: C.bg, overflow: 'hidden',
  }

  const headerStyle: React.CSSProperties = {
    padding: '12px 14px 10px',
    borderBottom: `1px solid ${C.border}`,
    flexShrink: 0,
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8,
  }

  const bodyStyle: React.CSSProperties = { flex: 1, overflowY: 'auto', padding: '14px' }

  const PrimaryBtn = ({ label, onClick, disabled = false }: { label: string; onClick: () => void; disabled?: boolean }) => (
    <button onClick={onClick} disabled={disabled} style={{
      background: disabled ? C.muted : C.blue, color: '#fff', border: 'none', borderRadius: 8,
      padding: '8px 16px', fontSize: 12, fontWeight: 700,
      cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>{label}</button>
  )

  const BackBtn = ({ to }: { to: BWStep | 'parent' }) => (
    <button onClick={() => to === 'parent' ? onBack() : setStep(to)} style={{
      background: 'none', border: 'none', cursor: 'pointer', padding: 0,
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 11, color: C.muted, marginBottom: 6,
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M7.5 2L3.5 6l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  )

  const CloseBtn = () => onClose ? (
    <button onClick={onClose} style={{
      background: 'none', border: 'none', cursor: 'pointer',
      color: C.muted, fontSize: 16, lineHeight: 1, padding: '2px 4px', flexShrink: 0,
    }} title="Close">×</button>
  ) : null

  const copyText = async (text: string, tab: 'config' | 'claude' | 'figma') => {
    try { await navigator.clipboard.writeText(text) } catch { prompt('Copy:', text) }
    setCopied(tab)
    setTimeout(() => setCopied(null), 2200)
  }

  // ─── Step: Pick foundation ────────────────────────────────────────────────

  if (step === 'pick') return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <div>
          <BackBtn to="parent" />
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 3 }}>Choose your foundation</div>
          <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
            Pick the component library your team will use. Drift will scaffold your config, Storybook stories, and optionally a Figma library.
          </div>
        </div>
        <CloseBtn />
      </div>
      <div style={{ ...bodyStyle, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {DS_FOUNDATIONS.map(f => (
          <button
            key={f.id}
            onClick={() => { setFoundation(f); setStep('preview') }}
            style={{
              background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10,
              padding: '12px', cursor: 'pointer', textAlign: 'left',
              fontFamily: 'Inter, system-ui, sans-serif', transition: 'all 0.15s',
              display: 'flex', flexDirection: 'column', gap: 6,
            }}
            onMouseEnter={e => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.borderColor = f.color
              el.style.background = `${f.color}12`
            }}
            onMouseLeave={e => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.borderColor = C.border
              el.style.background = C.surface
            }}
          >
            <div style={{
              width: 30, height: 30, borderRadius: 8, flexShrink: 0,
              background: `${f.color}20`, border: `1px solid ${f.color}50`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 900, color: f.color, letterSpacing: -0.5,
            }}>
              {f.name[0]}
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.text, marginBottom: 2 }}>{f.name}</div>
              <div style={{ fontSize: 10, color: C.muted, lineHeight: 1.4 }}>{f.tagline}</div>
            </div>
            <div style={{ fontSize: 10, color: f.color, fontWeight: 600, marginTop: 2 }}>
              {f.components.length} components →
            </div>
          </button>
        ))}
      </div>
    </div>
  )

  // ─── Step: Preview + confirm ──────────────────────────────────────────────

  if (step === 'preview' && foundation) return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <div>
          <BackBtn to="pick" />
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 2 }}>{foundation.name}</div>
          <div style={{ fontSize: 11, color: C.muted }}>{foundation.tagline}</div>
        </div>
        <CloseBtn />
      </div>
      <div style={{ ...bodyStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* External link cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {([
            {
              label: 'Live component preview',
              sub: 'See all components in action',
              url: foundation.previewUrl,
              color: foundation.color,
              icon: '▶',
            },
            {
              label: 'Documentation',
              sub: foundation.docsUrl,
              url: foundation.docsUrl,
              color: C.blue,
              icon: '◎',
            },
            {
              label: 'Figma community library',
              sub: 'Free template — import directly into your Figma workspace',
              url: foundation.figmaCommunityUrl,
              color: C.purple,
              icon: '◈',
            },
          ]).map(({ label, sub, url, color, icon }) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10,
                padding: '10px 12px', textDecoration: 'none', transition: 'border-color 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget as HTMLAnchorElement).style.borderColor = color}
              onMouseLeave={e => (e.currentTarget as HTMLAnchorElement).style.borderColor = C.border}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div style={{
                  width: 28, height: 28, borderRadius: 7, flexShrink: 0,
                  background: `${color}15`, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: 13, color,
                }}>{icon}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: C.text }}>{label}</div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</div>
                </div>
              </div>
              {/* External link arrow */}
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" style={{ color: C.muted, flexShrink: 0 }}>
                <path d="M2 10L10 2M10 2H5M10 2v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </a>
          ))}
        </div>

        {/* Component chips */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: C.muted, letterSpacing: 0.5, marginBottom: 8, textTransform: 'uppercase' }}>
            {foundation.components.length} components included in Drift registry
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {foundation.components.map(c => (
              <span key={c} style={{
                fontSize: 10, padding: '2px 7px', borderRadius: 4,
                background: `${foundation.color}15`, color: foundation.color,
                border: `1px solid ${foundation.color}30`, fontWeight: 500,
              }}>{c}</span>
            ))}
          </div>
        </div>

        {/* Install command */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: C.muted, letterSpacing: 0.5, marginBottom: 5, textTransform: 'uppercase' }}>Install</div>
          <div style={{
            background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8,
            padding: '9px 12px', fontFamily: 'monospace', fontSize: 11, color: C.text,
          }}>{foundation.installCmd}</div>
        </div>

        <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
          <PrimaryBtn label="Use this foundation →" onClick={() => setStep('tokens')} />
          <button onClick={() => setStep('pick')} style={{
            background: 'none', border: `1px solid ${C.border}`, borderRadius: 8,
            padding: '8px 12px', fontSize: 12, color: C.muted, cursor: 'pointer',
            fontFamily: 'Inter, system-ui, sans-serif',
          }}>Pick different</button>
        </div>
      </div>
    </div>
  )

  // ─── Step: Brand tokens ───────────────────────────────────────────────────

  if (step === 'tokens') return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <div>
          <BackBtn to="preview" />
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 3 }}>Brand tokens</div>
          <div style={{ fontSize: 11, color: C.muted }}>Customize how {foundation?.name} looks for your product.</div>
        </div>
        <CloseBtn />
      </div>
      <div style={{ ...bodyStyle, display: 'flex', flexDirection: 'column', gap: 18 }}>

        {/* Primary color */}
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Primary brand color
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative', width: 42, height: 42, flexShrink: 0 }}>
              <div style={{ width: 42, height: 42, borderRadius: 10, background: primaryColor, border: `2px solid ${C.border}`, cursor: 'pointer' }} />
              <input
                type="color"
                value={primaryColor}
                onChange={e => setPrimaryColor(e.target.value)}
                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }}
              />
            </div>
            <input
              type="text"
              value={primaryColor}
              onChange={e => setPrimaryColor(e.target.value)}
              style={{
                flex: 1, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8,
                padding: '8px 10px', color: C.text, fontSize: 12, fontFamily: 'monospace', outline: 'none',
              }}
            />
          </div>
        </div>

        {/* Border radius */}
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Corner style
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            {([
              { val: 'sharp' as const,   label: 'Sharp',   px: 0  },
              { val: 'rounded' as const, label: 'Rounded', px: 6  },
              { val: 'pill' as const,    label: 'Pill',    px: 12 },
            ]).map(opt => (
              <button
                key={opt.val}
                onClick={() => setBorderRadius(opt.val)}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                  padding: '10px 8px', borderRadius: 8, cursor: 'pointer',
                  background: borderRadius === opt.val ? `${C.blue}15` : C.surface,
                  border: `1.5px solid ${borderRadius === opt.val ? C.blue : C.border}`,
                  fontFamily: 'Inter, system-ui, sans-serif', transition: 'all 0.15s',
                }}
              >
                <div style={{ width: 36, height: 20, background: C.muted, borderRadius: `${opt.px}px`, opacity: 0.65 }} />
                <span style={{ fontSize: 10, color: borderRadius === opt.val ? C.blue : C.muted, fontWeight: 600 }}>{opt.label}</span>
                <span style={{ fontSize: 9, color: C.muted }}>{opt.px}px</span>
              </button>
            ))}
          </div>
        </div>

        {/* Font */}
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Font family
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {([
              { val: 'inter' as const,  label: 'Inter',     sub: 'Modern, legible — recommended', family: 'Inter, sans-serif' },
              { val: 'system' as const, label: 'System UI', sub: 'San Francisco · Segoe UI · Roboto', family: 'system-ui, sans-serif' },
              { val: 'custom' as const, label: 'Custom…',   sub: 'Enter a Google Font or family name', family: 'inherit' },
            ]).map(opt => (
              <label key={opt.val} style={{
                display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                padding: '8px 10px', borderRadius: 8,
                background: fontChoice === opt.val ? `${C.blue}10` : 'transparent',
                border: `1px solid ${fontChoice === opt.val ? C.blue : C.border}`,
                transition: 'all 0.15s',
              }}>
                <input
                  type="radio"
                  name="bw-font"
                  value={opt.val}
                  checked={fontChoice === opt.val}
                  onChange={() => setFontChoice(opt.val)}
                  style={{ accentColor: C.blue, flexShrink: 0 }}
                />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: fontChoice === opt.val ? C.blue : C.text, fontFamily: opt.family }}>{opt.label}</div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 1 }}>{opt.sub}</div>
                </div>
              </label>
            ))}
            {fontChoice === 'custom' && (
              <input
                type="text"
                value={customFont}
                onChange={e => setCustomFont(e.target.value)}
                placeholder="Geist, Poppins, DM Sans, …"
                style={{
                  background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8,
                  padding: '8px 10px', color: C.text, fontSize: 12, outline: 'none',
                  fontFamily: 'Inter, system-ui, sans-serif',
                }}
              />
            )}
          </div>
        </div>

        {/* Figma scaffold option */}
        <div style={{
          background: `${C.purple}08`, border: `1px solid ${C.purple}30`,
          borderRadius: 10, padding: '12px',
        }}>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeFigma}
              onChange={e => setIncludeFigma(e.target.checked)}
              style={{ accentColor: C.purple, marginTop: 2, flexShrink: 0 }}
            />
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.text, marginBottom: 3 }}>
                ◈ Generate Figma library via MCP
              </div>
              <div style={{ fontSize: 10, color: C.muted, lineHeight: 1.5 }}>
                Produces a paste-ready prompt that creates a full component library page in your Figma file — named "🎨 {foundation?.name} Library".
                {!hasFigmaToken && (
                  <span style={{ color: C.orange }}>
                    {' '}Tip: add your Figma token in Settings so Drift can also read your file.
                  </span>
                )}
              </div>
            </div>
          </label>
          {includeFigma && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.purple}20` }}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: C.muted, marginBottom: 5, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Figma file key <span style={{ fontWeight: 400, textTransform: 'none' }}>(optional — pre-fills the prompt)</span>
              </label>
              <input
                type="text"
                value={figmaFileKey}
                onChange={e => setFigmaFileKey(e.target.value)}
                placeholder="yO7V6x2VhxuIhDyR24fQ2h"
                style={{
                  width: '100%', boxSizing: 'border-box',
                  background: C.bg, border: `1px solid ${C.border}`,
                  borderRadius: 7, padding: '7px 10px', color: C.text,
                  fontSize: 12, fontFamily: 'monospace', outline: 'none',
                }}
              />
              <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>
                Found in your Figma URL: figma.com/design/<strong style={{ color: C.text }}>THIS_PART</strong>/your-file
              </div>
            </div>
          )}
        </div>

        <PrimaryBtn label="Generate scaffold →" onClick={() => setStep('output')} disabled={!foundation} />
      </div>
    </div>
  )

  // ─── Step: Scaffold output ────────────────────────────────────────────────

  if (step === 'output' && foundation) {
    const configText = buildBootstrapConfig(foundation, primaryColor)
    const claudeText = buildBootstrapClaudeMd(foundation, primaryColor)
    const figmaText  = buildFigmaMcpPrompt(foundation, primaryColor, borderRadius, fontValue, figmaFileKey)

    type OutputTab = 'config' | 'claude' | 'figma'
    const tabs: Array<{ key: OutputTab; label: string; show: boolean }> = [
      { key: 'config', label: 'drift.config.ts', show: true },
      { key: 'claude', label: 'CLAUDE.md',        show: true },
      { key: 'figma',  label: '◈ Figma MCP',      show: includeFigma },
    ]
    const activeText = outputTab === 'config' ? configText : outputTab === 'claude' ? claudeText : figmaText

    return (
      <div style={panelStyle}>
        <div style={headerStyle}>
          <div>
            <BackBtn to="tokens" />
            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 3 }}>Your scaffold is ready 🎉</div>
            <div style={{ fontSize: 11, color: C.muted }}>Copy into your project to start tracking {foundation.name} coverage.</div>
          </div>
          <CloseBtn />
        </div>

        {/* Install reminder banner */}
        <div style={{
          padding: '8px 14px', flexShrink: 0,
          background: `${foundation.color}12`,
          borderBottom: `1px solid ${C.border}`,
          fontSize: 11, color: foundation.color, lineHeight: 1.7,
        }}>
          1. <code style={{ fontFamily: 'monospace', background: `${foundation.color}20`, padding: '1px 5px', borderRadius: 4 }}>{foundation.installCmd}</code>
          {'  '}
          2. <code style={{ fontFamily: 'monospace', background: `${foundation.color}20`, padding: '1px 5px', borderRadius: 4 }}>npm run drift-sync</code>
        </div>

        {/* Tab bar */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
          {tabs.filter(t => t.show).map(t => (
            <button
              key={t.key}
              onClick={() => setOutputTab(t.key)}
              style={{
                padding: '8px 12px', border: 'none', cursor: 'pointer',
                fontSize: 11, fontWeight: outputTab === t.key ? 700 : 400,
                color: outputTab === t.key ? C.blue : C.muted,
                background: outputTab === t.key ? `${C.blue}10` : 'transparent',
                borderBottom: outputTab === t.key ? `2px solid ${C.blue}` : '2px solid transparent',
                fontFamily: 'Inter, system-ui, sans-serif', transition: 'all 0.12s',
              }}
            >{t.label}</button>
          ))}
        </div>

        {/* Figma tab info strip */}
        {outputTab === 'figma' && (
          <div style={{
            padding: '7px 14px', flexShrink: 0,
            background: `${C.purple}10`, borderBottom: `1px solid ${C.border}`,
            fontSize: 10, color: C.purple, lineHeight: 1.6,
          }}>
            Paste this into Claude Code or Cursor with the Figma MCP enabled. It creates your full component library page in Figma.
          </div>
        )}

        {/* Code output */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
          <pre style={{
            margin: 0, padding: '12px', borderRadius: 8, fontSize: 10, lineHeight: 1.75,
            background: C.surface, border: `1px solid ${C.border}`,
            whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: C.text, fontFamily: 'monospace',
          }}>{activeText}</pre>
        </div>

        {/* Footer actions */}
        <div style={{
          padding: '10px 14px 12px', borderTop: `1px solid ${C.border}`,
          flexShrink: 0, display: 'flex', gap: 8,
        }}>
          <button
            onClick={() => copyText(activeText, outputTab)}
            style={{
              flex: 1,
              background: copied === outputTab ? `${C.green}20` : C.blue,
              color: copied === outputTab ? C.green : '#fff',
              border: `1px solid ${copied === outputTab ? C.green : 'transparent'}`,
              borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'Inter, system-ui, sans-serif', transition: 'all 0.2s',
            }}
          >
            {copied === outputTab
              ? '✓ Copied'
              : outputTab === 'config' ? 'Copy drift.config.ts'
              : outputTab === 'claude' ? 'Copy CLAUDE.md'
              : 'Copy Figma MCP prompt'}
          </button>
          <button
            onClick={() => onDone(configText)}
            style={{
              background: C.green, color: '#000', border: 'none', borderRadius: 8,
              padding: '8px 14px', fontSize: 12, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'Inter, system-ui, sans-serif',
            }}
          >Done →</button>
        </div>
      </div>
    )
  }

  return null
}
