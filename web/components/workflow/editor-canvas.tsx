"use client";

import { useCallback, useRef, useEffect } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  Handle,
  Position,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  useReactFlow,
  type NodeProps,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from "@xyflow/react";
import { SelectionMode } from "@xyflow/system";
import { cn } from "@workbench/ui/utils";
import { useWorkflowStore } from "@/stores/workflow-store";
import { useI18n } from "@/lib/i18n";
import { IconGitBranch, IconTrash, IconZoomIn, IconZoomOut, IconMaximize, IconLayoutAlignTop } from "@tabler/icons-react";

function WorkflowNode({ id, data, selected }: NodeProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-2 rounded-md border bg-card shadow-sm min-w-[160px]",
        "hover:border-primary/50 transition-colors",
        selected ? "border-primary ring-1 ring-primary" : "border-border",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !border-2 !border-border !bg-background hover:!border-primary !transition-colors"
      />
      <span className="text-xs font-medium truncate">{String(data.label)}</span>
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !border-2 !border-border !bg-background hover:!border-primary !transition-colors"
      />
    </div>
  );
}

const nodeTypes = { default: WorkflowNode };

function FlowCanvas() {
  const {
    selectedWorkflowId,
    nodes,
    edges,
    setNodes,
    setEdges,
    addNode,
    selectNode,
    selectedNodeId,
    deleteNode,
  } = useWorkflowStore();
  const t = useI18n().workflow.editorCanvas;

  const { zoomIn, zoomOut, fitView, screenToFlowPosition } = useReactFlow();

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const current = useWorkflowStore.getState();
      const nextNodes = applyNodeChanges(changes, current.nodes);
      setNodes(nextNodes);

      const removeIds = changes
        .filter((c): c is { type: "remove"; id: string } => c.type === "remove")
        .map((c) => c.id);
      if (removeIds.length > 0) {
        const nextEdges = current.edges.filter(
          (e) => !removeIds.includes(e.source) && !removeIds.includes(e.target),
        );
        setEdges(nextEdges);
        if (current.selectedNodeId && removeIds.includes(current.selectedNodeId)) {
          selectNode(null);
        }
      }
    },
    [setNodes, setEdges, selectNode],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const current = useWorkflowStore.getState();
      setEdges(applyEdgeChanges(changes, current.edges));
    },
    [setEdges],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      const current = useWorkflowStore.getState();
      const exists = current.edges.some(
        (e) => e.source === connection.source && e.target === connection.target,
      );
      if (exists) return;
      const newEdge = {
        id: `edge-${connection.source}-${connection.target}-${Date.now()}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
      };
      setEdges([...current.edges, newEdge]);
    },
    [setEdges],
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const nodeType = e.dataTransfer.getData("application/workflow-node");
      if (!nodeType) return;
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addNode(nodeType, position);
    },
    [addNode, screenToFlowPosition],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const tag = (event.target as HTMLElement)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (event.target as HTMLElement)?.isContentEditable
      )
        return;

      const state = useWorkflowStore.getState();
      const selId = state.selectedNodeId;
      if (!selId) return;

      event.preventDefault();
      deleteNode(selId);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteNode]);

  const handleAutoLayout = useCallback(() => {
    const state = useWorkflowStore.getState();
    const currentNodes = state.nodes;
    const currentEdges = state.edges;
    if (currentNodes.length === 0) return;

    const hasIncoming = new Set(currentEdges.map((e) => e.target));
    const roots = currentNodes.filter((n) => !hasIncoming.has(n.id));
    const laid = new Map<string, { level: number; order: number }>();

    const queue = roots.map((n, i) => ({ id: n.id, level: 0, order: i }));
    for (const item of queue) {
      if (laid.has(item.id)) continue;
      laid.set(item.id, { level: item.level, order: item.order });
      const children = currentEdges
        .filter((e) => e.source === item.id)
        .map((e) => e.target);
      children.forEach((childId, ci) => {
        if (!laid.has(childId)) {
          queue.push({ id: childId, level: item.level + 1, order: ci });
        }
      });
    }

    let nextLevel = 0;
    for (const [, v] of laid) nextLevel = Math.max(nextLevel, v.level);
    currentNodes.forEach((n, i) => {
      if (!laid.has(n.id))
        laid.set(n.id, { level: nextLevel + 1, order: i });
    });

    const X_GAP = 220;
    const Y_GAP = 100;
    const levels = new Map<number, number>();
    const orderCount = new Map<number, number>();
    for (const [, v] of laid)
      orderCount.set(v.level, (orderCount.get(v.level) ?? 0) + 1);

    const nextNodes = currentNodes.map((n) => {
      const pos = laid.get(n.id)!;
      const levelCount = orderCount.get(pos.level) ?? 1;
      levels.set(pos.level, (levels.get(pos.level) ?? 0) + 1);
      return {
        ...n,
        position: {
          x: 40 + pos.level * X_GAP,
          y:
            40 +
            (levels.get(pos.level)! - 1) * Y_GAP -
            ((levelCount - 1) * Y_GAP) / 2 +
            Y_GAP / 2,
        },
      };
    });
    setNodes(nextNodes);
  }, [setNodes]);

  if (!selectedWorkflowId) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="text-center">
          <IconGitBranch className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">{t.selectWorkflow}</p>
          <p className="mt-1 text-[11px] text-muted-foreground/60">
            {t.createOrSelect}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_event, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        onDragOver={onDragOver}
        onDrop={onDrop}
        fitView
        fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
        nodesDraggable
        nodesConnectable
        elementsSelectable
        edgesReconnectable
        panOnDrag={[1]}
        selectionOnDrag
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode={["Meta", "Control", "Shift"]}
        panOnScroll
        zoomOnScroll
        zoomOnDoubleClick
        zoomOnPinch
        minZoom={0.2}
        maxZoom={2}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
        className="flex-1"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={0.75} />

        <MiniMap
          zoomable
          pannable
          position="bottom-right"
          className="!w-28 !h-20"
          maskColor="hsl(var(--background) / 0.7)"
        />

        <Panel
          position="top-center"
          className="flex items-center gap-1 h-8 px-2 rounded-md border border-border bg-background/90 backdrop-blur shadow-sm"
        >
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {t.nodeCount.replace("{count}", String(nodes.length))}
          </span>
          <span className="text-[10px] text-muted-foreground/40">·</span>
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {t.connectionCount.replace("{count}", String(edges.length))}
          </span>

          <span className="w-px h-4 bg-border mx-1" />

          <button
            className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors"
            title={t.zoomOut}
            onClick={() => zoomOut({ duration: 150 })}
          >
            <IconZoomOut className="h-3 w-3 text-muted-foreground" />
          </button>
          <button
            className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors"
            title={t.zoomIn}
            onClick={() => zoomIn({ duration: 150 })}
          >
            <IconZoomIn className="h-3 w-3 text-muted-foreground" />
          </button>

          <span className="w-px h-4 bg-border mx-1" />

          <button
            className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors"
            title={t.fitToView}
            onClick={() => fitView({ maxZoom: 1, padding: 0.2, duration: 200 })}
          >
            <IconMaximize className="h-3 w-3 text-muted-foreground" />
          </button>

          <button
            className="flex items-center gap-1 h-6 px-1.5 rounded hover:bg-accent transition-colors text-[10px] text-muted-foreground"
            title={t.autoLayout}
            onClick={handleAutoLayout}
          >
            <IconLayoutAlignTop className="h-3 w-3" />
            {t.layout}
          </button>

          {selectedNodeId && (
            <>
              <span className="w-px h-4 bg-border mx-1" />
              <button
                className="flex items-center gap-1 h-6 px-1.5 rounded hover:bg-destructive/10 text-[10px] text-muted-foreground hover:text-destructive transition-colors"
                title={t.deleteNode}
                onClick={() => deleteNode(selectedNodeId)}
              >
                <IconTrash className="h-3 w-3" />
                {t.delete}
              </button>
            </>
          )}
        </Panel>

        {nodes.length === 0 && (
          <Panel position="top-center" className="!top-1/2 !-translate-y-1/2">
            <div className="text-center pointer-events-none select-none">
              <IconGitBranch className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground/60">
                {t.dragHint}
              </p>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

export function EditorCanvas() {
  return (
    <ReactFlowProvider>
      <FlowCanvas />
    </ReactFlowProvider>
  );
}
