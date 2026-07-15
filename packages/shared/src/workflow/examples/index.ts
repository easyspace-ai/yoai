import { normalizeWorkflow } from '../normalize.ts'
import type { WorkflowNodeV1, WorkflowV1 } from '../types.ts'
import { WORKFLOW_EXAMPLE_DEFINITIONS } from '../../../../../examples/apps/workflow/examples/definitions.ts'
import type { InstantiatedWorkflowExample, WorkflowExample } from '../../../../../examples/apps/workflow/examples/types.ts'

export type { WorkflowExample, WorkflowExampleWorkflow, InstantiatedWorkflowExample } from '../../../../../examples/apps/workflow/examples/types.ts'
export {
  RSS_DAILY_DIGEST_EXAMPLE,
  AI_RESEARCH_LOOP_EXAMPLE,
  WEBHOOK_NOTIFICATION_EXAMPLE,
  SCHEDULED_SUMMARY_EXAMPLE,
  WORKFLOW_EXAMPLE_DEFINITIONS,
} from '../../../../../examples/apps/workflow/examples/definitions.ts'

export const WORKFLOW_EXAMPLES: WorkflowExample[] = [...WORKFLOW_EXAMPLE_DEFINITIONS]

function generateWorkflowId(): string {
  return `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function remapWorkflowReferences(
  nodes: WorkflowNodeV1[],
  idMap: Map<string, string>,
): WorkflowNodeV1[] {
  return nodes.map(node => {
    if (node.type !== 'loop' && node.type !== 'subworkflow') return node
    const config = { ...node.config } as { workflowId?: string }
    const oldTargetId = config.workflowId?.trim()
    if (oldTargetId && idMap.has(oldTargetId)) {
      config.workflowId = idMap.get(oldTargetId)!
    }
    return { ...node, config: config as WorkflowNodeV1['config'] }
  })
}

export function instantiateWorkflowExample(
  example: WorkflowExample,
  now = new Date().toISOString(),
): InstantiatedWorkflowExample {
  const idMap = new Map<string, string>()
  for (const partial of example.workflows) {
    idMap.set(partial.id, generateWorkflowId())
  }

  const mainPartial = example.workflows[example.workflows.length - 1]
  const mainWorkflowId = idMap.get(mainPartial.id)!

  const workflows = example.workflows.map((partial, index) => {
    const newId = idMap.get(partial.id)!
    const nodes = remapWorkflowReferences(partial.nodes as WorkflowNodeV1[], idMap)
    return normalizeWorkflow(
      {
        id: newId,
        name: partial.name,
        enabled: false,
        callableByAgent: false,
        env: [],
        nodes,
        connections: partial.connections,
        createdAt: now,
        updatedAt: now,
        lastRunAt: '',
        nextRunAt: '',
        lastStatus: 'idle',
        lastMessage: '',
        runs: [],
      },
      index,
      now,
    )
  })

  return { example, workflows, mainWorkflowId }
}

export function listWorkflowExampleSummaries() {
  return WORKFLOW_EXAMPLES.map(example => ({
    id: example.id,
    name: example.name,
    nameZh: example.nameZh,
    description: example.description,
    descriptionZh: example.descriptionZh,
    teaches: example.teaches,
    teachesZh: example.teachesZh,
    workflowCount: example.workflows.length,
  }))
}
