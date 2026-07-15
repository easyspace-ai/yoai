import { describe, expect, it } from 'bun:test'
import { coerceInputToPayload, buildRunInputJson, missingRequiredInput } from '../input.ts'

describe('workflow input helpers', () => {
  it('coerces schema fields with defaults', () => {
    const payload = coerceInputToPayload(
      [{ key: 'name', label: 'Name', type: 'text', required: true, options: [], defaultValue: 'anon', description: '' }],
      {},
    )
    expect(payload.json).toEqual({ name: 'anon' })
  })

  it('reports missing required fields', () => {
    const missing = missingRequiredInput(
      [{ key: 'topic', label: 'Topic', type: 'text', required: true, options: [], defaultValue: '', description: '' }],
      {},
    )
    expect(missing).toBe('Topic')
  })

  it('builds default run input JSON from schema', () => {
    const inputJson = buildRunInputJson([
      {
        key: 'rssUrl',
        label: 'RSS',
        type: 'text',
        required: false,
        options: [],
        defaultValue: 'https://hnrss.org/frontpage',
        description: '',
      },
    ])
    expect(JSON.parse(inputJson)).toEqual({ rssUrl: 'https://hnrss.org/frontpage' })
  })
})
