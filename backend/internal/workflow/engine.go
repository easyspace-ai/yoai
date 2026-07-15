package workflow

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"
)

// Engine executes workflow definitions.
type Engine struct {
	db     interface{} // *sql.DB — for future use (node executors may need DB access)
	logger *ExecutionLogger
}

// ExecutionLogger provides real-time logging during execution.
type ExecutionLogger struct {
	mu    sync.Mutex
	lines []string
	onLog func(line string) // Optional callback for live log streaming
}

// NewEngine creates a new workflow execution engine.
func NewEngine(db interface{}) *Engine {
	return &Engine{db: db, logger: &ExecutionLogger{}}
}

// SetLogCallback sets a callback for real-time log streaming.
func (e *Engine) SetLogCallback(fn func(line string)) {
	e.logger.onLog = fn
}

// Execute runs a workflow definition and returns the execution record.
func (e *Engine) Execute(wf *WorkflowDef, input map[string]interface{}) *ExecutionRecord {
	e.logger = &ExecutionLogger{onLog: e.logger.onLog}
	record := &ExecutionRecord{
		ID:         fmt.Sprintf("exec-%d", time.Now().UnixMilli()),
		WorkflowID: wf.ID,
		Status:     StatusRunning,
		StartedAt:  time.Now().UTC(),
	}

	e.logger.Log("[INFO] Starting workflow execution: %s", wf.Name)

	// Build adjacency graph
	graph := buildGraph(wf.Nodes, wf.Edges)

	// Find executable groups via Kahn's algorithm
	groups, err := topologicalGroups(graph, wf.Nodes)
	if err != nil {
		e.logger.Log("[ERROR] Invalid workflow graph: %v", err)
		now := time.Now().UTC()
		record.FinishedAt = &now
		record.Status = StatusFailed
		record.Logs = e.logger.String()
		return record
	}

	e.logger.Log("[INFO] Resolved %d execution groups (levels)", len(groups))

	// Data flow: map of node outputs
	nodeOutputs := make(map[string]interface{})
	nodeResults := make(map[string]NodeResult)
	var mu sync.Mutex

	// Seed input data into trigger nodes
	for _, node := range wf.Nodes {
		switch node.Type {
		case NodeManualTrigger, NodeCronTrigger, NodeWebhookTrigger:
			nodeOutputs[node.ID] = input
		}
	}

	// Execute groups sequentially, nodes within group in parallel
	for level, group := range groups {
		e.logger.Log("[INFO] Executing group %d (%d nodes)", level+1, len(group))

		var wg sync.WaitGroup
		errCh := make(chan error, len(group))

		for _, nodeID := range group {
			wg.Add(1)
			go func(nid string) {
				defer wg.Done()

				node := findNode(wf.Nodes, nid)
				if node == nil {
					errCh <- fmt.Errorf("node %s not found", nid)
					return
				}

				// Collect inputs from upstream nodes
				inputs := collectInputs(wf.Edges, nid, nodeOutputs)

				e.logger.Log("[NODE] %s (%s) — inputs: %d", node.Label, node.Type, len(inputs))

				start := time.Now()
				output, err := executeNode(node, inputs, e)
				elapsed := time.Since(start).Milliseconds()

				mu.Lock()
				if err != nil {
					nodeResults[nid] = NodeResult{
						NodeID: nid, Status: "failed",
						Error: err.Error(), DurationMs: elapsed,
					}
					e.logger.Log("[ERROR] Node '%s' failed: %v", node.Label, err)
				} else {
					nodeOutputs[nid] = output
					outputJSON, _ := json.Marshal(output)
					nodeResults[nid] = NodeResult{
						NodeID: nid, Status: "success",
						Output: truncate(string(outputJSON), 500), DurationMs: elapsed,
					}
					e.logger.Log("[OK] Node '%s' completed in %dms", node.Label, elapsed)
				}
				mu.Unlock()

				if err != nil {
					errCh <- err
				}
			}(nodeID)
		}

		wg.Wait()
		close(errCh)

		// Check for failures
		if len(errCh) > 0 {
			e.logger.Log("[ERROR] Group %d failed with %d error(s)", level+1, len(errCh))
			now := time.Now().UTC()
			record.FinishedAt = &now
			record.Status = StatusFailed
			record.Logs = e.logger.String()
			record.NodeResults = serializeNodeResults(nodeResults)
			return record
		}
	}

	e.logger.Log("[INFO] Workflow completed successfully")

	now := time.Now().UTC()
	record.FinishedAt = &now
	record.Status = StatusSuccess
	record.Logs = e.logger.String()
	record.NodeResults = serializeNodeResults(nodeResults)
	return record
}

// ==================== Graph Operations ====================

// graph maps node → downstream nodes
type graph map[string][]string

func buildGraph(nodes []WorkflowNode, edges []WorkflowEdge) graph {
	g := make(graph)
	for _, n := range nodes {
		g[n.ID] = nil
	}
	for _, e := range edges {
		g[e.SourceNodeID] = append(g[e.SourceNodeID], e.TargetNodeID)
	}
	return g
}

// topologicalGroups returns groups of nodes that can execute in parallel.
// Each group can be executed after all previous groups complete.
func topologicalGroups(g graph, nodes []WorkflowNode) ([][]string, error) {
	// Compute in-degree for each node
	inDegree := make(map[string]int)
	for _, node := range nodes {
		inDegree[node.ID] = 0
	}
	for _, targets := range g {
		for _, t := range targets {
			inDegree[t]++
		}
	}

	var groups [][]string
	remaining := len(nodes)
	processed := make(map[string]bool)

	for remaining > 0 {
		var group []string
		for _, node := range nodes {
			if processed[node.ID] {
				continue
			}
			if inDegree[node.ID] == 0 {
				group = append(group, node.ID)
			}
		}

		if len(group) == 0 {
			return nil, fmt.Errorf("cycle detected in workflow graph: %d nodes remain unprocessed", remaining)
		}

		groups = append(groups, group)

		// Process group: decrement in-degree of downstream nodes
		for _, nid := range group {
			processed[nid] = true
			remaining--
			for _, downstream := range g[nid] {
				inDegree[downstream]--
			}
		}
	}

	return groups, nil
}

// ==================== Node Helpers ====================

func findNode(nodes []WorkflowNode, id string) *WorkflowNode {
	for i := range nodes {
		if nodes[i].ID == id {
			return &nodes[i]
		}
	}
	return nil
}

// collectInputs gathers outputs from upstream nodes connected to the given node.
func collectInputs(edges []WorkflowEdge, nodeID string, outputs map[string]interface{}) map[string]interface{} {
	inputs := make(map[string]interface{})
	for _, e := range edges {
		if e.TargetNodeID == nodeID {
			if val, ok := outputs[e.SourceNodeID]; ok {
				portID := e.TargetPortID
				if portID == "" {
					portID = "default"
				}
				inputs[portID] = val
			}
		}
	}
	return inputs
}

// ==================== Node Execution ====================

// executeNode runs a single node's logic.
func executeNode(node *WorkflowNode, inputs map[string]interface{}, engine *Engine) (interface{}, error) {
	// Parse node config
	var config map[string]interface{}
	if node.Config != nil {
		json.Unmarshal(node.Config, &config)
	}
	if config == nil {
		config = make(map[string]interface{})
	}

	switch node.Type {
	// Triggers — pass input through
	case NodeManualTrigger, NodeCronTrigger, NodeWebhookTrigger:
		return inputs, nil

	// Sources
	case NodeRSSSource:
		return executeRSSNode(config, inputs)
	case NodeAPIRequest:
		return executeAPINode(config, inputs)
	case NodeFileWatch:
		return executeFileWatchNode(config, inputs)
	case NodeKBQuery:
		return executeKBQueryNode(config, inputs)

	// AI
	case NodeSummarize:
		return executeSummarizeNode(config, inputs)
	case NodeTranslate:
		return executeTranslateNode(config, inputs)
	case NodeClassify:
		return executeClassifyNode(config, inputs)
	case NodeExtractEntities:
		return executeExtractEntitiesNode(config, inputs)
	case NodeCustomPrompt:
		return executeCustomPromptNode(config, inputs)

	// Transform
	case NodeFilter:
		return executeFilterNode(config, inputs)
	case NodeDeduplicate:
		return executeDeduplicateNode(config, inputs)
	case NodeTemplate:
		return executeTemplateNode(config, inputs)
	case NodeFormatConvert:
		return executeFormatConvertNode(config, inputs)

	// Flow
	case NodeLoop:
		return executeLoopNode(node.ID, config, inputs, engine)
	case NodeCondition:
		return executeConditionNode(config, inputs)
	case NodeMerge:
		return executeMergeNode(config, inputs)
	case NodeDelay:
		return executeDelayNode(config, inputs)

	// Store
	case NodeSaveToKB:
		return executeSaveToKBNode(config, inputs)
	case NodeSaveMarkdown:
		return executeSaveMarkdownNode(config, inputs)
	case NodeExport:
		return executeExportNode(config, inputs)

	// Notify
	case NodeSlack, NodeTelegram, NodeEmail, NodeWebhook, NodeNotification:
		return executeNotificationNode(node.Type, config, inputs)

	default:
		return nil, fmt.Errorf("unknown node type: %s", node.Type)
	}
}

// ==================== Node Implementations ====================

func executeRSSNode(config, inputs map[string]interface{}) (interface{}, error) {
	url := getString(config, "url")
	if url == "" {
		return nil, fmt.Errorf("RSS node requires a 'url' config")
	}
	log.Printf("[RSS] Would fetch feed from: %s", url)
	// TODO: integrate with actual RSS fetcher
	return map[string]interface{}{
		"source": url,
		"items":  []interface{}{},
	}, nil
}

func executeAPINode(config, inputs map[string]interface{}) (interface{}, error) {
	url := getString(config, "url")
	method := getString(config, "method")
	if method == "" {
		method = "GET"
	}
	log.Printf("[API] Would call %s %s", method, url)
	return map[string]interface{}{"status": 200, "url": url}, nil
}

func executeFileWatchNode(config, inputs map[string]interface{}) (interface{}, error) {
	path := getString(config, "path")
	if path == "" {
		path = "."
	}
	log.Printf("[FileWatch] Would watch: %s", path)
	return []interface{}{}, nil
}

func executeKBQueryNode(config, inputs map[string]interface{}) (interface{}, error) {
	query := getString(config, "query")
	log.Printf("[KB] Would search: %s", query)
	return []interface{}{}, nil
}

func executeSummarizeNode(config, inputs map[string]interface{}) (interface{}, error) {
	text := getInputString(inputs, "in")
	log.Printf("[Summarize] Would summarize %d chars", len(text))
	return map[string]interface{}{"summary": "(AI summary placeholder)", "original_length": len(text)}, nil
}

func executeTranslateNode(config, inputs map[string]interface{}) (interface{}, error) {
	text := getInputString(inputs, "in")
	target := getString(config, "targetLang")
	if target == "" {
		target = "zh"
	}
	log.Printf("[Translate] Would translate to %s", target)
	return map[string]interface{}{"translation": fmt.Sprintf("(AI translation to %s)", target), "source_length": len(text)}, nil
}

func executeClassifyNode(config, inputs map[string]interface{}) (interface{}, error) {
	text := getInputString(inputs, "in")
	categories := getStringArray(config, "categories")
	log.Printf("[Classify] Would classify into: %v", categories)
	return map[string]interface{}{"classification": "(AI classification placeholder)", "input_length": len(text)}, nil
}

func executeExtractEntitiesNode(config, inputs map[string]interface{}) (interface{}, error) {
	text := getInputString(inputs, "in")
	log.Printf("[Entities] Would extract from %d chars", len(text))
	return []interface{}{
		map[string]interface{}{"name": "Example Entity", "type": "placeholder"},
	}, nil
}

func executeCustomPromptNode(config, inputs map[string]interface{}) (interface{}, error) {
	prompt := getString(config, "prompt")
	log.Printf("[CustomPrompt] Would execute: %.100s", prompt)
	return map[string]interface{}{"response": "(AI response placeholder)", "prompt_length": len(prompt)}, nil
}

func executeFilterNode(config, inputs map[string]interface{}) (interface{}, error) {
	field := getString(config, "field")
	operator := getString(config, "operator")
	value := config["value"]
	log.Printf("[Filter] field=%s op=%s value=%v", field, operator, value)

	items := getArrayInput(inputs, "in")
	if len(items) == 0 {
		return map[string]interface{}{"matched": []interface{}{}, "unmatched": []interface{}{}}, nil
	}

	// Simple filter: pass all items through
	return map[string]interface{}{
		"matched":   items,
		"unmatched": []interface{}{},
	}, nil
}

func executeDeduplicateNode(config, inputs map[string]interface{}) (interface{}, error) {
	items := getArrayInput(inputs, "in")
	seen := make(map[string]bool)
	var unique []interface{}
	for _, item := range items {
		key := fmt.Sprintf("%v", item)
		if !seen[key] {
			seen[key] = true
			unique = append(unique, item)
		}
	}
	log.Printf("[Deduplicate] %d → %d items", len(items), len(unique))
	return unique, nil
}

func executeTemplateNode(config, inputs map[string]interface{}) (interface{}, error) {
	template := getString(config, "template")
	log.Printf("[Template] Would render template (%d chars)", len(template))
	return fmt.Sprintf("(rendered from template: %.50s...)", template), nil
}

func executeFormatConvertNode(config, inputs map[string]interface{}) (interface{}, error) {
	from := getString(config, "fromFormat")
	to := getString(config, "toFormat")
	log.Printf("[Convert] %s → %s", from, to)
	return "(converted output)", nil
}

// ==================== Loop Node (z8run-style) ====================

func executeLoopNode(nodeID string, config, inputs map[string]interface{}, engine *Engine) (interface{}, error) {
	items := getArrayInput(inputs, "in")
	if len(items) == 0 {
		engine.logger.Log("[LOOP] No items to iterate")
		return []interface{}{}, nil
	}

	engine.logger.Log("[LOOP] Iterating over %d items", len(items))
	var results []interface{}

	for i, item := range items {
		engine.logger.Log("[LOOP] Item %d/%d", i+1, len(items))
		results = append(results, item)
		// In a real implementation, the subgraph connected to the "item" port
		// would execute for each item. For now, we just collect them.
	}

	return results, nil
}

func executeConditionNode(config, inputs map[string]interface{}) (interface{}, error) {
	field := getString(config, "field")
	operator := getString(config, "operator")
	value := config["value"]

	// Extract value from input
	var inputVal interface{}
	for _, v := range inputs {
		if m, ok := v.(map[string]interface{}); ok {
			if fv, ok := m[field]; ok {
				inputVal = fv
				break
			}
		}
	}

	log.Printf("[Condition] field=%s op=%s expected=%v actual=%v", field, operator, value, inputVal)
	// Default: take true branch
	return map[string]interface{}{"branch": "true", "input": inputVal}, nil
}

func executeMergeNode(config, inputs map[string]interface{}) (interface{}, error) {
	// Merge all inputs into a single structure
	merged := make(map[string]interface{})
	for k, v := range inputs {
		merged[k] = v
	}
	log.Printf("[Merge] Combined %d input(s)", len(inputs))
	return merged, nil
}

func executeDelayNode(config, inputs map[string]interface{}) (interface{}, error) {
	durationMs := getInt(config, "durationMs")
	if durationMs <= 0 {
		durationMs = 1000
	}
	log.Printf("[Delay] Waiting %dms", durationMs)
	time.Sleep(time.Duration(durationMs) * time.Millisecond)
	return inputs, nil
}

func executeSaveToKBNode(config, inputs map[string]interface{}) (interface{}, error) {
	title := getString(config, "title")
	log.Printf("[SaveToKB] Would save with title: %s", title)
	return map[string]interface{}{"saved": true, "title": title}, nil
}

func executeSaveMarkdownNode(config, inputs map[string]interface{}) (interface{}, error) {
	filename := getString(config, "filename")
	if filename == "" {
		filename = "output.md"
	}
	log.Printf("[SaveMarkdown] Would save to: %s", filename)
	return map[string]interface{}{"path": filename, "saved": true}, nil
}

func executeExportNode(config, inputs map[string]interface{}) (interface{}, error) {
	format := getString(config, "format")
	if format == "" {
		format = "json"
	}
	log.Printf("[Export] Would export as %s", format)
	return map[string]interface{}{"exported": true, "format": format}, nil
}

func executeNotificationNode(nodeType NodeType, config, inputs map[string]interface{}) (interface{}, error) {
	channel := string(nodeType)
	recipient := getString(config, "recipient")
	message := getString(config, "message")
	log.Printf("[Notify/%s] Would send to %s: %.100s", channel, recipient, message)
	return map[string]interface{}{"sent": true, "channel": channel}, nil
}

// ==================== Helpers ====================

func getString(m map[string]interface{}, key string) string {
	if v, ok := m[key]; ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return ""
}

func getInt(m map[string]interface{}, key string) int {
	if v, ok := m[key]; ok {
		switch n := v.(type) {
		case float64:
			return int(n)
		case int:
			return n
		case int64:
			return int(n)
		}
	}
	return 0
}

func getStringArray(m map[string]interface{}, key string) []string {
	if v, ok := m[key]; ok {
		if arr, ok := v.([]interface{}); ok {
			var result []string
			for _, item := range arr {
				result = append(result, fmt.Sprintf("%v", item))
			}
			return result
		}
	}
	return nil
}

func getInputString(inputs map[string]interface{}, key string) string {
	for _, v := range inputs {
		switch val := v.(type) {
		case string:
			return val
		case map[string]interface{}:
			if s, ok := val[key]; ok {
				return fmt.Sprintf("%v", s)
			}
			// Return JSON of entire object
			if b, err := json.Marshal(val); err == nil {
				return string(b)
			}
		}
	}
	return ""
}

func getArrayInput(inputs map[string]interface{}, key string) []interface{} {
	for _, v := range inputs {
		if arr, ok := v.([]interface{}); ok {
			return arr
		}
	}
	return nil
}

func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}

// ==================== Logging ====================

func (l *ExecutionLogger) Log(format string, args ...interface{}) {
	l.mu.Lock()
	defer l.mu.Unlock()

	line := fmt.Sprintf("[%s] %s", time.Now().Format("15:04:05.000"), fmt.Sprintf(format, args...))
	l.lines = append(l.lines, line)
	if l.onLog != nil {
		l.onLog(line)
	}
}

func (l *ExecutionLogger) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	result := ""
	for _, line := range l.lines {
		result += line + "\n"
	}
	return result
}

// ==================== Serialization ====================

func serializeNodeResults(results map[string]NodeResult) string {
	data, _ := json.Marshal(results)
	return string(data)
}

// Ensure context is used (for future cancellation support)
var _ = context.Background
var _ = sync.WaitGroup{}
