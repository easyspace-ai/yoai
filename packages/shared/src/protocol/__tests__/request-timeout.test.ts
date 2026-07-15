import { describe, expect, it } from 'bun:test'
import { REQUEST_TIMEOUT_MS } from '../types.ts'
import {
  FEED_NETWORK_TIMEOUT_MS,
  WORKFLOW_RPC_TIMEOUT_MS,
  WORKFLOW_START_TIMEOUT_MS,
  resolveRequestTimeoutMs,
} from '../request-timeout.ts'

describe('resolveRequestTimeoutMs', () => {
  it('uses a short timeout for workflow start RPCs', () => {
    expect(resolveRequestTimeoutMs('workflows:run')).toBe(WORKFLOW_START_TIMEOUT_MS)
    expect(resolveRequestTimeoutMs('workflows:runNode')).toBe(WORKFLOW_START_TIMEOUT_MS)
    expect(resolveRequestTimeoutMs('platform:invoke', ['ws', 'workflows:run'])).toBe(
      WORKFLOW_START_TIMEOUT_MS,
    )
    expect(
      resolveRequestTimeoutMs('apps:invoke', ['ws', 'platform', 'platform/workflows:run']),
    ).toBe(WORKFLOW_START_TIMEOUT_MS)
  })

  it('uses extended timeouts for feed network RPCs', () => {
    expect(resolveRequestTimeoutMs('feeds:refresh')).toBe(FEED_NETWORK_TIMEOUT_MS)
    expect(resolveRequestTimeoutMs('feeds:subscribe')).toBe(FEED_NETWORK_TIMEOUT_MS)
    expect(
      resolveRequestTimeoutMs('apps:invoke', ['ws', 'platform', 'platform/feeds:refresh']),
    ).toBe(FEED_NETWORK_TIMEOUT_MS)
  })

  it('uses workflow timeout for other workflow channels', () => {
    expect(resolveRequestTimeoutMs('workflows:getStatus')).toBe(WORKFLOW_RPC_TIMEOUT_MS)
    expect(resolveRequestTimeoutMs('platform:invoke', ['ws', 'workflows:get'])).toBe(
      WORKFLOW_RPC_TIMEOUT_MS,
    )
  })

  it('falls back to the default timeout', () => {
    expect(resolveRequestTimeoutMs('sessions:get')).toBe(REQUEST_TIMEOUT_MS)
    expect(resolveRequestTimeoutMs('apps:invoke', ['ws', 'some-app', 'activate'])).toBe(
      REQUEST_TIMEOUT_MS,
    )
  })
})
