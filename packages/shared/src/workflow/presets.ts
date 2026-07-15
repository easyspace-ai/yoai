import { normalizeWorkflowNode } from './normalize.ts'
import type { WorkflowNodePresetV1, WorkflowNodeV1 } from './types.ts'

export function generatePresetId(): string {
  return `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Snapshot a configured node into a reusable palette preset. */
export function presetFromNode(id: string, label: string, node: WorkflowNodeV1): WorkflowNodePresetV1 {
  return {
    id,
    label: label.trim() || node.name.trim() || node.type,
    icon: '',
    nodeType: node.type,
    nodeName: node.name,
    config: structuredClone(node.config),
  }
}

/** Build a node from a saved preset at the given canvas position. */
export function createNodeFromPreset(
  preset: WorkflowNodePresetV1,
  position: { x: number; y: number },
  createId: () => string,
): WorkflowNodeV1 | null {
  const normalized = normalizeWorkflowNode(
    {
      id: createId(),
      type: preset.nodeType,
      name: preset.nodeName,
      position,
      disabled: false,
      config: preset.config,
    },
    0,
  )
  if (!normalized) return null
  return { ...normalized, name: preset.nodeName || normalized.name }
}
