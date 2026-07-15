/**
 * DApps — Independent Third-Party App Launcher types.
 *
 * DApps are standalone binaries (Go, Rust, etc.) that run as separate OS processes
 * with their own web UI on a local port. Craft discovers them, spawns the binary on
 * demand, and opens the UI in a dedicated BrowserWindow.
 */

/** Manifest schema for a dapp (read from manifest.json) */
export interface DappManifest {
  /** Manifest schema version — currently 1 */
  schemaVersion: 1

  /** Unique id (must match directory name) */
  id: string

  /** Display name in the sidebar */
  name: string

  /** Short description (shown in tooltip / detail hover) */
  description?: string

  /** Semantic version of this dapp */
  version: string

  /** Icon path relative to dapp directory, or a lucide icon name */
  icon?: string

  /** Executable to spawn. Relative to dapp directory, or absolute. */
  command: string

  /** CLI args for the command */
  args?: string[]

  /** Environment variables to set for the child process */
  env?: Record<string, string>

  /** Working directory for the child process (default: dapp directory) */
  cwd?: string

  /** URL to poll for readiness (GET, expect 200) before opening browser. */
  healthUrl?: string

  /** Max ms to wait for healthUrl to respond (default: 15_000) */
  readyTimeoutMs?: number

  /** URL to open in the browser window once healthy. */
  openUrl?: string

  /** Port the app listens on. Used to construct openUrl and detect conflicts. */
  port?: number

  /** Idle timeout in ms — keep process alive after browser window close.
   *  Default: 0 (stop immediately on window close). */
  idleTimeoutMs?: number

  /** If true, start the process at Craft startup and keep it running. */
  autostart?: boolean
}

/** Dapp lifecycle status */
export type DappStatus = 'stopped' | 'starting' | 'running' | 'idling' | 'error'

/** Information about a discovered dapp (manifest + runtime state) */
export interface DappInfo {
  /** Unique id (matches directory name + manifest.id) */
  id: string

  /** Display name */
  name: string

  /** Short description */
  description?: string

  /** Semantic version */
  version: string

  /** Icon reference from manifest (path or lucide icon name) */
  icon?: string

  /** Current lifecycle status */
  status: DappStatus

  /** Error message if status is 'error' */
  error?: string

  /** The directory path where this dapp is installed */
  dappDir: string
}

/** Result from launching a dapp */
export interface DappLaunchResult {
  status: DappStatus
  error?: string
}

import { homedir } from 'os'
import { join } from 'path'

/** Base directory for all dapps */
export function getDappsBaseDir(): string {
  return join(homedir(), '.craft-agent', 'dapps')
}
