import { describe, expect, it } from 'bun:test'
import { handleWorkflowList, handleWorkflowRun } from './workflow.ts'
import type { SessionToolContext } from '../context.ts'

function makeContext(overrides: Partial<SessionToolContext> = {}): SessionToolContext {
  return {
    sessionId: 'sess-1',
    workspacePath: '/tmp/ws',
    sourcesPath: '/tmp/ws/sources',
    skillsPath: '/tmp/ws/skills',
    plansFolderPath: '/tmp/ws/plans',
    callbacks: { onPlanSubmitted: () => {}, onAuthRequest: () => {} },
    fs: {
      exists: () => false,
      readFile: () => '',
      readFileBuffer: () => Buffer.from(''),
      writeFile: () => {},
      isDirectory: () => false,
      readdir: () => [],
      stat: () => ({ size: 0, isDirectory: () => false }),
    },
    loadSourceConfig: () => null,
    ...overrides,
  }
}

describe('workflow session tools', () => {
  it('workflow_list reports when workflows are unavailable', async () => {
    const result = await handleWorkflowList(makeContext())
    expect(result.isError).toBe(true)
    expect(result.content[0].text).toContain('not configured')
  })

  it('workflow_list formats callable workflows', async () => {
    const result = await handleWorkflowList(
      makeContext({
        listCallableWorkflows: () => [
          {
            id: 'wf-1',
            name: 'Digest',
            description: 'Daily digest',
            inputs: [{ key: 'url', type: 'text', required: false, description: 'Feed URL' }],
          },
        ],
      }),
    )
    expect(result.isError).toBeFalsy()
    expect(result.content[0].text).toContain('Digest')
    expect(result.content[0].text).toContain('wf-1')
  })

  it('workflow_run enforces callable gate via backend callback', async () => {
    const result = await handleWorkflowRun(makeContext(), { workflow: 'missing' })
    expect(result.isError).toBe(true)
  })

  it('workflow_run returns output from backend', async () => {
    const result = await handleWorkflowRun(
      makeContext({
        runWorkflowForAgent: async () => ({
          ok: true,
          status: 'success',
          message: 'done',
          output: '{"items":1}',
          runId: 'run-1',
        }),
      }),
      { workflow: 'Digest', input: { url: 'https://example.com' } },
    )
    expect(result.isError).toBeFalsy()
    expect(result.content[0].text).toContain('success')
    expect(result.content[0].text).toContain('run-1')
  })
})
