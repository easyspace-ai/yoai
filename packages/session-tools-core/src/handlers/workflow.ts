/**
 * Workflow session tools — list callable workflows and run them by name/id.
 */

import type { SessionToolContext } from '../context.ts';
import type { ToolResult } from '../types.ts';
import { successResponse, errorResponse } from '../response.ts';

// ---------------------------------------------------------------------------
// workflow_list
// ---------------------------------------------------------------------------

export async function handleWorkflowList(ctx: SessionToolContext): Promise<ToolResult> {
  if (!ctx.listCallableWorkflows) {
    return errorResponse('Workflow automation is not configured for this workspace.');
  }

  try {
    const workflows = ctx.listCallableWorkflows();
    if (workflows.length === 0) {
      return successResponse('No agent-callable workflows are enabled in this workspace.');
    }

    const lines = workflows.map(workflow => {
      const inputSummary = workflow.inputs.length
        ? workflow.inputs
            .map(input => `${input.key}${input.required ? '' : '?'} (${input.type})`)
            .join(', ')
        : 'no inputs';
      return `- ${workflow.name} [id=${workflow.id}]: ${workflow.description} Inputs: ${inputSummary}`;
    });

    return successResponse(`Callable workflows:\n${lines.join('\n')}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return errorResponse(`Failed to list workflows: ${message}`);
  }
}

// ---------------------------------------------------------------------------
// workflow_run
// ---------------------------------------------------------------------------

export interface WorkflowRunArgs {
  workflow: string;
  input?: Record<string, unknown>;
}

export async function handleWorkflowRun(
  ctx: SessionToolContext,
  args: WorkflowRunArgs,
): Promise<ToolResult> {
  if (!ctx.runWorkflowForAgent) {
    return errorResponse('Workflow automation is not configured for this workspace.');
  }

  const workflowRef = args.workflow?.trim();
  if (!workflowRef) {
    return errorResponse('Provide a workflow name or id.');
  }

  try {
    const result = await ctx.runWorkflowForAgent(workflowRef, args.input);
    if (!result.ok) {
      return errorResponse(result.message);
    }

    const parts = [
      `Workflow "${workflowRef}" finished with status ${result.status}.`,
      result.runId ? `Run id: ${result.runId}.` : '',
      result.output ? `Output:\n${result.output}` : result.message,
    ].filter(Boolean);

    return successResponse(parts.join('\n'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return errorResponse(`Failed to run workflow: ${message}`);
  }
}
