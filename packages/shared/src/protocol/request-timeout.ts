import { REQUEST_TIMEOUT_MS } from './types.ts'

/** Startup RPCs — must return quickly with a runId (not wait for graph completion). */
export const WORKFLOW_START_TIMEOUT_MS = 10_000

/** Workflow status/list/get — in-memory reads; should stay well under the default. */
export const WORKFLOW_RPC_TIMEOUT_MS = 30_000

/** Feed fetch/subscribe can exceed the default client timeout. */
export const FEED_NETWORK_TIMEOUT_MS = 120_000

const PLATFORM_PREFIX = 'platform/'

function platformMethodFromAppsInvokeArgs(args?: unknown[]): string | null {
  if (!args || args.length < 3) return null
  const method = args[2]
  if (typeof method !== 'string' || !method.startsWith(PLATFORM_PREFIX)) return null
  return method.slice(PLATFORM_PREFIX.length)
}

function platformMethodFromPlatformInvokeArgs(args?: unknown[]): string | null {
  if (!args || args.length < 2) return null
  const channel = args[1]
  return typeof channel === 'string' ? channel : null
}

function timeoutForPlatformChannel(channel: string): number | null {
  if (channel === 'workflows:run' || channel === 'workflows:runNode') {
    return WORKFLOW_START_TIMEOUT_MS
  }
  if (channel.startsWith('workflows:')) {
    return WORKFLOW_RPC_TIMEOUT_MS
  }
  if (channel === 'feeds:refresh' || channel === 'feeds:subscribe') {
    return FEED_NETWORK_TIMEOUT_MS
  }
  return null
}

/**
 * Resolve per-channel RPC timeout for WsRpcClient.
 * apps:invoke and platform:invoke inspect the nested platform method when present.
 */
export function resolveRequestTimeoutMs(channel: string, args?: unknown[]): number {
  if (channel === 'apps:invoke') {
    const nested = platformMethodFromAppsInvokeArgs(args)
    if (nested) {
      const nestedTimeout = timeoutForPlatformChannel(nested)
      if (nestedTimeout != null) return nestedTimeout
    }
  }

  if (channel === 'platform:invoke') {
    const nested = platformMethodFromPlatformInvokeArgs(args)
    if (nested) {
      const nestedTimeout = timeoutForPlatformChannel(nested)
      if (nestedTimeout != null) return nestedTimeout
    }
  }

  const direct = timeoutForPlatformChannel(channel)
  if (direct != null) return direct

  return REQUEST_TIMEOUT_MS
}
