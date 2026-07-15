import { describe, expect, it } from 'bun:test'
import { instantiateWorkflowExample, WORKFLOW_EXAMPLES } from '../examples/index.ts'

describe('workflow examples', () => {
  it('defines at least four learning examples', () => {
    expect(WORKFLOW_EXAMPLES.length).toBeGreaterThanOrEqual(4)
  })

  for (const example of WORKFLOW_EXAMPLES) {
    it(`instantiates valid workflows for ${example.id}`, () => {
      const { workflows, mainWorkflowId } = instantiateWorkflowExample(example, '2026-07-08T00:00:00.000Z')
      expect(workflows.length).toBe(example.workflows.length)
      expect(workflows.some(w => w.id === mainWorkflowId)).toBe(true)

      for (const workflow of workflows) {
        expect(workflow.nodes.length).toBeGreaterThan(0)
        expect(workflow.connections.length).toBeGreaterThan(0)
      }

      for (const workflow of workflows) {
        for (const node of workflow.nodes) {
          if (node.type !== 'loop' && node.type !== 'subworkflow') continue
          const targetId = node.config.workflowId
          if (!targetId) continue
          expect(workflows.some(w => w.id === targetId)).toBe(true)
        }
      }
    })
  }
})
