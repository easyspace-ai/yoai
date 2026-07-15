import { describe, expect, it } from 'bun:test'
import { coerceInputToPayload } from '../input.ts'
import { runGraph } from '../executor.ts'
import { defaultWorkflowSettings, normalizeWorkflow } from '../normalize.ts'
import { interpolate, resolveExpr } from '../expression.ts'

describe('workflow expressions', () => {
  it('resolves {{json.key}} from upstream payload', () => {
    const payload = { json: { rssUrl: 'https://hnrss.org/frontpage' }, text: '' }
    expect(interpolate('{{json.rssUrl}}', payload)).toBe('https://hnrss.org/frontpage')
  })

  it('falls back {{$input.key}} to payload.json when node has no typed inputs', () => {
    const payload = { json: { rssUrl: 'https://hnrss.org/frontpage' }, text: '' }
    expect(interpolate('{{$input.rssUrl}}', payload)).toBe('https://hnrss.org/frontpage')
  })

  it('prefers typed node inputs over payload.json for {{$input.key}}', () => {
    const payload = { json: { rssUrl: 'from-payload' }, text: '' }
    const scope = { input: { rssUrl: 'from-node-input' } }
    expect(resolveExpr(payload, '$input.rssUrl', scope)).toBe('from-node-input')
  })

  it('migrates {{$input.triggerKey}} to {{json.triggerKey}} on workflow load', () => {
    const wf = normalizeWorkflow(
      {
        nodes: [
          {
            id: 't',
            type: 'manual-trigger',
            config: {
              inputSchema: [
                {
                  key: 'rssUrl',
                  label: 'RSS',
                  type: 'text',
                  required: false,
                  options: [],
                  defaultValue: 'https://hnrss.org/frontpage',
                  description: '',
                },
              ],
            },
          },
          {
            id: 'h',
            type: 'http-request',
            config: { method: 'GET', url: '{{$input.rssUrl}}', headers: [], body: '', timeoutMs: 30000 },
          },
        ],
        connections: [],
      },
      0,
      '2026-07-08T00:00:00.000Z',
    )
    const http = wf.nodes.find(n => n.id === 'h')
    expect(http?.type).toBe('http-request')
    if (http?.type === 'http-request') {
      expect(http.config.url).toBe('{{json.rssUrl}}')
    }
  })

  it('runs RSS fetch with {{$input.rssUrl}} against manual-trigger defaults', async () => {
    const originalFetch = globalThis.fetch
    const fetchMock = async () => new Response('<rss><channel></channel></rss>', { status: 200 })
    let calledUrl = ''
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = String(input)
      return fetchMock()
    }) as typeof fetch

    const workflow = normalizeWorkflow(
      {
        id: 'wf-rss',
        name: 'RSS',
        enabled: true,
        nodes: [
          {
            id: 't',
            type: 'manual-trigger',
            config: {
              inputSchema: [
                {
                  key: 'rssUrl',
                  label: 'RSS',
                  type: 'text',
                  required: false,
                  options: [],
                  defaultValue: 'https://hnrss.org/frontpage',
                  description: '',
                },
              ],
            },
          },
          {
            id: 'h',
            type: 'http-request',
            config: {
              method: 'GET',
              url: '{{$input.rssUrl}}',
              headers: [],
              body: '',
              timeoutMs: 30000,
              parseJson: false,
            },
          },
        ],
        connections: [{ id: 'e1', source: 't', sourceHandle: 'out', target: 'h', targetHandle: 'in' }],
      },
      0,
      '2026-07-08T00:00:00.000Z',
    )

    const trigger = workflow.nodes.find(n => n.type === 'manual-trigger')!
    const inputSchema = trigger.type === 'manual-trigger' ? trigger.config.inputSchema : undefined
    const initialPayload = coerceInputToPayload(inputSchema, {})

    const result = await runGraph(workflow, trigger.id, initialPayload, {
      settings: defaultWorkflowSettings('2026-07-08T00:00:00.000Z'),
      workflows: [workflow],
      modules: [],
      workspaceRoot: '/tmp/workflow-test',
    })

    expect(result.status).toBe('success')
    expect(calledUrl).toBe('https://hnrss.org/frontpage')
    globalThis.fetch = originalFetch
  })
})
