import { describe, expect, it } from 'bun:test'
import { normalizeWorkflow, defaultWorkflowSettings } from '../normalize.ts'
import { executeNode, type NodeExecutorDeps } from '../nodes/execute.ts'
import { runGraph } from '../executor.ts'
import type { WorkflowNodeV1, WorkflowPayload, WorkflowV1 } from '../types.ts'

const NOW = '2026-07-07T00:00:00.000Z'

type NodeSpec = {
  id: string
  type: string
  name?: string
  config?: Record<string, unknown>
}

type ConnSpec = { id: string; source: string; sourceHandle?: string; target: string; targetHandle?: string }

function wf(spec: {
  id: string
  name?: string
  nodes: NodeSpec[]
  connections?: ConnSpec[]
}): WorkflowV1 {
  const raw = {
    enabled: true,
    ...spec,
    connections: (spec.connections ?? []).map(c => ({
      sourceHandle: 'out',
      targetHandle: 'in',
      ...c,
    })),
  }
  return normalizeWorkflow(raw as never, 0, NOW)
}

function parseOut(result: { outputJson: string }): unknown {
  return JSON.parse(result.outputJson || 'null')
}

async function testNode(
  node: NodeSpec,
  mockJson = '{}',
  opts: { extraWorkflows?: WorkflowV1[] } = {},
): Promise<{ status: string; message: string; outputJson: string; error: string }> {
  const target = wf({ id: 'wf-under-test', name: 'wf-under-test', nodes: [node] })
  const workflows = [target, ...(opts.extraWorkflows ?? [])]
  const settings = defaultWorkflowSettings(NOW)
  const payload: WorkflowPayload = {
    json: (() => {
      try {
        return JSON.parse(mockJson)
      } catch {
        return mockJson
      }
    })(),
    text: mockJson,
  }

  const runGraphInner = async (
    workflow: WorkflowV1,
    triggerNodeId: string,
    initialPayload: WorkflowPayload,
    ctx: { depth: number; loop?: { index: number; item: unknown; total: number }; runVars?: Record<string, unknown> },
  ) => {
    const result = await runGraph(workflow, triggerNodeId, initialPayload, {
      settings,
      workflows,
      modules: [],
      workspaceRoot: '/tmp/workflow-test',
      depth: ctx.depth,
      loop: ctx.loop,
      runVars: ctx.runVars,
    })
    return {
      status: result.status === 'error' ? ('error' as const) : ('success' as const),
      errorMessage: result.errorMessage,
      output: result.output,
    }
  }

  const nodeDeps: NodeExecutorDeps = {
    settings,
    workflows,
    modules: [],
    runWorkspace: '/tmp/workflow-test',
    depth: 0,
    runVars: {},
    runGraph: runGraphInner,
  }

  const normalized = normalizeWorkflowNode(node, 0)
  const outcome = await executeNode(normalized, payload, [payload], {}, nodeDeps)
  return {
    status: 'success',
    message: outcome.message,
    outputJson: JSON.stringify(outcome.payload.json),
    error: '',
  }
}

function normalizeWorkflowNode(node: NodeSpec, index: number): WorkflowNodeV1 {
  return normalizeWorkflow({ nodes: [node as never] }, index, NOW).nodes[0]!
}

describe('loop', () => {
  const incBody = (): WorkflowV1 =>
    wf({
      id: 'body',
      name: 'Body',
      nodes: [
        { id: 'bm', type: 'manual-trigger', config: {} },
        { id: 'bc', type: 'code', config: { code: 'return { n: (Number($json.n) || 0) + 1 }' } },
      ],
      connections: [{ id: 'be1', source: 'bm', target: 'bc' }],
    })

  it('loops the body until the stop condition holds (condition mode)', async () => {
    const result = await testNode(
      {
        id: 'lp',
        type: 'loop',
        config: { workflowId: 'body', maxIterations: 10, leftExpr: 'json.n', operator: 'gte', rightValue: '3' },
      },
      '{"n":0}',
      { extraWorkflows: [incBody()] },
    )
    expect(result.status).toBe('success')
    const out = parseOut(result) as { n: number; _iterations: number; _done: boolean }
    expect(out.n).toBe(3)
    expect(out._iterations).toBe(3)
    expect(out._done).toBe(true)
  })

  it('maps each array item through the body (foreach, sequential)', async () => {
    const body = wf({
      id: 'fe-body',
      name: 'FeBody',
      nodes: [
        { id: 'bm', type: 'manual-trigger', config: {} },
        {
          id: 'bs',
          type: 'set-fields',
          config: { fields: [{ key: 'out', value: '{{$loop.item}}!' }], keepIncoming: false },
        },
      ],
      connections: [{ id: 'be1', source: 'bm', target: 'bs' }],
    })
    const result = await testNode(
      { id: 'lp', type: 'loop', config: { workflowId: 'fe-body', mode: 'foreach', execution: 'sequential', maxIterations: 10 } },
      '["a","b","c"]',
      { extraWorkflows: [body] },
    )
    expect(result.status).toBe('success')
    expect(parseOut(result)).toEqual([{ out: 'a!' }, { out: 'b!' }, { out: 'c!' }])
  })

  it('maps array items in parallel and preserves order (foreach, parallel)', async () => {
    const body = wf({
      id: 'fe-par',
      name: 'FePar',
      nodes: [
        { id: 'bm', type: 'manual-trigger', config: {} },
        {
          id: 'bs',
          type: 'set-fields',
          config: { fields: [{ key: 'out', value: '{{$loop.item}}-{{$loop.index}}' }], keepIncoming: false },
        },
      ],
      connections: [{ id: 'be1', source: 'bm', target: 'bs' }],
    })
    const result = await testNode(
      {
        id: 'lp',
        type: 'loop',
        config: { workflowId: 'fe-par', mode: 'foreach', execution: 'parallel', concurrency: 3, maxIterations: 10 },
      },
      '["a","b","c"]',
      { extraWorkflows: [body] },
    )
    expect(result.status).toBe('success')
    expect(parseOut(result)).toEqual([{ out: 'a-0' }, { out: 'b-1' }, { out: 'c-2' }])
    expect(result.message).toContain('(parallel)')
  })

  it('aborts the run when a foreach item fails without continueOnError', async () => {
    const body = wf({
      id: 'fe-failfast',
      name: 'FeFailFast',
      nodes: [
        { id: 'bm', type: 'manual-trigger', config: {} },
        { id: 'bc', type: 'code', config: { code: "if ($json === 'bad') throw new Error('boom'); return { ok: $json }" } },
      ],
      connections: [{ id: 'be1', source: 'bm', target: 'bc' }],
    })
    await expect(
      testNode(
        { id: 'lp', type: 'loop', config: { workflowId: 'fe-failfast', mode: 'foreach', execution: 'sequential', maxIterations: 10 } },
        '["a","bad","c"]',
        { extraWorkflows: [body] },
      ),
    ).rejects.toThrow('boom')
  })

  it('stops at maxIterations when the condition never holds (_done false)', async () => {
    const result = await testNode(
      {
        id: 'lp',
        type: 'loop',
        config: { workflowId: 'body', maxIterations: 3, leftExpr: 'json.n', operator: 'gte', rightValue: '999' },
      },
      '{"n":0}',
      { extraWorkflows: [incBody()] },
    )
    expect(result.status).toBe('success')
    const out = parseOut(result) as { n: number; _iterations: number; _done: boolean }
    expect(out._iterations).toBe(3)
    expect(out._done).toBe(false)
    expect(result.message).toBe('looped 3 (max)')
  })

  it('collects per-item errors when continueOnError is set (foreach)', async () => {
    const body = wf({
      id: 'fe-err',
      name: 'FeErr',
      nodes: [
        { id: 'bm', type: 'manual-trigger', config: {} },
        { id: 'bc', type: 'code', config: { code: "if ($json === 'bad') throw new Error('boom'); return { ok: $json }" } },
      ],
      connections: [{ id: 'be1', source: 'bm', target: 'bc' }],
    })
    const result = await testNode(
      {
        id: 'lp',
        type: 'loop',
        config: { workflowId: 'fe-err', mode: 'foreach', execution: 'sequential', continueOnError: true, maxIterations: 10 },
      },
      '["a","bad","c"]',
      { extraWorkflows: [body] },
    )
    expect(result.status).toBe('success')
    const out = parseOut(result) as { ok?: string; error?: string }[]
    expect(out[0]).toEqual({ ok: 'a' })
    expect(out[1]?.error).toContain('boom')
    expect(out[2]).toEqual({ ok: 'c' })
    expect(result.message).toContain('2/3')
  })
})

describe('condition prune', () => {
  it('prunes false branch', async () => {
    const workflow = wf({
      id: 'cond-wf',
      nodes: [
        { id: 't', type: 'manual-trigger' },
        { id: 'c', type: 'condition', config: { leftExpr: 'json.flag', operator: 'equals', rightValue: 'yes', caseSensitive: false } },
        { id: 'true-node', type: 'set-fields', config: { fields: [{ key: 'branch', value: 'true' }], keepIncoming: false } },
        { id: 'false-node', type: 'set-fields', config: { fields: [{ key: 'branch', value: 'false' }], keepIncoming: false } },
      ],
      connections: [
        { id: 'e1', source: 't', target: 'c' },
        { id: 'e2', source: 'c', sourceHandle: 'true', target: 'true-node' },
        { id: 'e3', source: 'c', sourceHandle: 'false', target: 'false-node' },
      ],
    })
    const settings = defaultWorkflowSettings(NOW)
    const result = await runGraph(workflow, 't', { json: { flag: 'no' }, text: '{"flag":"no"}' }, {
      settings,
      workflows: [workflow],
      modules: [],
      workspaceRoot: '/tmp',
    })
    const executed = result.nodeResults.map(r => r.nodeId)
    expect(executed).toContain('false-node')
    expect(executed).not.toContain('true-node')
  })
})
