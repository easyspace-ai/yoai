import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { spawnSync } from 'child_process'
import { getAppPanelsSourceEntry, hasAppPanelBundle } from './panel-bundle.ts'

export interface AppUiBuildResult {
  ok: boolean
  skipped?: boolean
  error?: string
}

function readPackageScripts(installPath: string): Record<string, string> | null {
  const pkgPath = join(installPath, 'package.json')
  if (!existsSync(pkgPath)) return null
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as { scripts?: Record<string, string> }
    return pkg.scripts ?? null
  } catch {
    return null
  }
}

export function shouldBuildAppPanels(installPath: string): boolean {
  if (getAppPanelsSourceEntry(installPath)) return true
  const scripts = readPackageScripts(installPath)
  if (!scripts) return false
  return Boolean(scripts['build:panels'] || scripts.build)
}

function runCommand(cwd: string, command: string, args: string[]): AppUiBuildResult {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'pipe',
    encoding: 'utf-8',
  })
  if (result.status === 0) return { ok: true }
  const stderr = result.stderr?.trim()
  const stdout = result.stdout?.trim()
  const detail = stderr || stdout || `exit code ${result.status ?? 'unknown'}`
  return { ok: false, error: detail }
}

function resolveBuildRunner(installPath: string): { command: string; installArgs: string[]; buildArgs: string[] } {
  if (existsSync(join(installPath, 'bun.lock')) || existsSync(join(installPath, 'bun.lockb'))) {
    return { command: 'bun', installArgs: ['install'], buildArgs: [] }
  }
  return { command: 'npm', installArgs: ['install'], buildArgs: [] }
}

/**
 * Build external v2 app panel modules into ui/dist/panels.mjs.
 * Runs during app install (and can be re-run manually).
 */
export function buildAppPanels(installPath: string): AppUiBuildResult {
  if (!shouldBuildAppPanels(installPath)) {
    return { ok: true, skipped: true }
  }

  if (hasAppPanelBundle(installPath) && !getAppPanelsSourceEntry(installPath)) {
    return { ok: true, skipped: true }
  }

  const scripts = readPackageScripts(installPath)
  const runner = resolveBuildRunner(installPath)

  if (scripts && (scripts['build:panels'] || scripts.build) && existsSync(join(installPath, 'package.json'))) {
    const installResult = runCommand(installPath, runner.command, runner.installArgs)
    if (!installResult.ok) return installResult

    const buildScript = scripts['build:panels'] ? 'build:panels' : 'build'
    const buildResult = runCommand(installPath, runner.command, ['run', buildScript])
    if (!buildResult.ok) return buildResult

    if (!hasAppPanelBundle(installPath)) {
      return {
        ok: false,
        error: `Panel build finished but ${join(installPath, 'ui/dist/panels.mjs')} was not produced`,
      }
    }
    return { ok: true }
  }

  return { ok: true, skipped: true }
}
