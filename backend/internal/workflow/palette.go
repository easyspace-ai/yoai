package workflow

// NodePalette returns all available node type definitions.
func NodePalette() []NodeDef {
	return []NodeDef{
		// ==================== Triggers ====================
		{
			Type: NodeManualTrigger, Label: "Manual", Category: CategoryTrigger,
			Icon: "Play", Description: "Manually triggered workflow start",
			InputPorts: []PortDef{}, OutputPorts: []PortDef{
				{ID: "trigger", Label: "Trigger", DataType: "trigger"},
			},
		},
		{
			Type: NodeCronTrigger, Label: "Cron", Category: CategoryTrigger,
			Icon: "Clock", Description: "Schedule-based trigger using cron expression",
			InputPorts: []PortDef{}, OutputPorts: []PortDef{
				{ID: "trigger", Label: "Trigger", DataType: "trigger"},
			},
		},
		{
			Type: NodeWebhookTrigger, Label: "Webhook", Category: CategoryTrigger,
			Icon: "Webhook", Description: "HTTP webhook trigger",
			InputPorts: []PortDef{}, OutputPorts: []PortDef{
				{ID: "payload", Label: "Payload", DataType: "object"},
			},
		},

		// ==================== Sources ====================
		{
			Type: NodeRSSSource, Label: "RSS Fetch", Category: CategorySource,
			Icon: "Rss", Description: "Fetch articles from RSS feed",
			InputPorts: []PortDef{{ID: "in", Label: "Trigger", DataType: "trigger"}},
			OutputPorts: []PortDef{{ID: "items", Label: "Articles", DataType: "array"}},
		},
		{
			Type: NodeAPIRequest, Label: "API Call", Category: CategorySource,
			Icon: "Globe", Description: "Make HTTP API request",
			InputPorts: []PortDef{{ID: "in", Label: "Trigger", DataType: "trigger"}},
			OutputPorts: []PortDef{{ID: "data", Label: "Response", DataType: "object"}},
		},
		{
			Type: NodeFileWatch, Label: "File Watch", Category: CategorySource,
			Icon: "FolderOpen", Description: "Watch for file changes",
			InputPorts: []PortDef{{ID: "in", Label: "Trigger", DataType: "trigger"}},
			OutputPorts: []PortDef{{ID: "files", Label: "Files", DataType: "array"}},
		},
		{
			Type: NodeKBQuery, Label: "KB Query", Category: CategorySource,
			Icon: "Search", Description: "Search knowledge base",
			InputPorts: []PortDef{{ID: "in", Label: "Trigger", DataType: "trigger"}},
			OutputPorts: []PortDef{{ID: "results", Label: "Results", DataType: "array"}},
		},

		// ==================== AI Processing ====================
		{
			Type: NodeSummarize, Label: "Summarize", Category: CategoryAI,
			Icon: "FileText", Description: "AI text summarization",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Summary", DataType: "string"}},
		},
		{
			Type: NodeTranslate, Label: "Translate", Category: CategoryAI,
			Icon: "Languages", Description: "AI translation",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Translated", DataType: "string"}},
		},
		{
			Type: NodeClassify, Label: "Classify", Category: CategoryAI,
			Icon: "Tag", Description: "AI text classification",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Categories", DataType: "object"}},
		},
		{
			Type: NodeExtractEntities, Label: "Entities", Category: CategoryAI,
			Icon: "Fingerprint", Description: "Entity extraction from text",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Entities", DataType: "array"}},
		},
		{
			Type: NodeCustomPrompt, Label: "Custom Prompt", Category: CategoryAI,
			Icon: "PenLine", Description: "Custom AI prompt with variables",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Response", DataType: "string"}},
		},

		// ==================== Transform ====================
		{
			Type: NodeFilter, Label: "Filter", Category: CategoryTransform,
			Icon: "Filter", Description: "Filter items by condition",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "array"}},
			OutputPorts: []PortDef{
				{ID: "matched", Label: "Matched", DataType: "array"},
				{ID: "unmatched", Label: "Unmatched", DataType: "array"},
			},
		},
		{
			Type: NodeDeduplicate, Label: "Deduplicate", Category: CategoryTransform,
			Icon: "CopyX", Description: "Remove duplicate items",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "array"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Unique", DataType: "array"}},
		},
		{
			Type: NodeTemplate, Label: "Template", Category: CategoryTransform,
			Icon: "LayoutTemplate", Description: "Render items through a template",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Rendered", DataType: "string"}},
		},
		{
			Type: NodeFormatConvert, Label: "Convert", Category: CategoryTransform,
			Icon: "ArrowLeftRight", Description: "Convert between formats (JSON, CSV, Markdown)",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Converted", DataType: "string"}},
		},

		// ==================== Flow Control ====================
		{
			Type: NodeLoop, Label: "Loop", Category: CategoryFlow,
			Icon: "Repeat", Description: "Loop over array items. z8run-style: item/done ports",
			InputPorts: []PortDef{
				{ID: "in", Label: "Items", DataType: "array"},
			},
			OutputPorts: []PortDef{
				{ID: "item", Label: "Each Item", DataType: "any"},
				{ID: "done", Label: "After Loop", DataType: "any"},
			},
		},
		{
			Type: NodeCondition, Label: "Condition", Category: CategoryFlow,
			Icon: "GitBranch", Description: "Branch based on condition",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{
				{ID: "true", Label: "True Branch", DataType: "any"},
				{ID: "false", Label: "False Branch", DataType: "any"},
			},
		},
		{
			Type: NodeMerge, Label: "Merge", Category: CategoryFlow,
			Icon: "Combine", Description: "Wait for multiple inputs and merge",
			InputPorts: []PortDef{
				{ID: "in1", Label: "Input 1", DataType: "any"},
				{ID: "in2", Label: "Input 2", DataType: "any"},
			},
			OutputPorts: []PortDef{{ID: "out", Label: "Merged", DataType: "any"}},
		},
		{
			Type: NodeDelay, Label: "Delay", Category: CategoryFlow,
			Icon: "Timer", Description: "Wait for a specified duration",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "After Delay", DataType: "any"}},
		},

		// ==================== Store ====================
		{
			Type: NodeSaveToKB, Label: "Save to KB", Category: CategoryStore,
			Icon: "BookOpen", Description: "Save output to knowledge base",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Saved", DataType: "object"}},
		},
		{
			Type: NodeSaveMarkdown, Label: "Save Markdown", Category: CategoryStore,
			Icon: "FileDown", Description: "Save output as Markdown file",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "File Path", DataType: "string"}},
		},
		{
			Type: NodeExport, Label: "Export", Category: CategoryStore,
			Icon: "Upload", Description: "Export data to external service",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Result", DataType: "object"}},
		},

		// ==================== Notify ====================
		{
			Type: NodeSlack, Label: "Slack", Category: CategoryNotify,
			Icon: "MessageSquare", Description: "Send Slack message",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Sent", DataType: "object"}},
		},
		{
			Type: NodeTelegram, Label: "Telegram", Category: CategoryNotify,
			Icon: "Send", Description: "Send Telegram message",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Sent", DataType: "object"}},
		},
		{
			Type: NodeEmail, Label: "Email", Category: CategoryNotify,
			Icon: "Mail", Description: "Send email notification",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Sent", DataType: "object"}},
		},
		{
			Type: NodeWebhook, Label: "Webhook", Category: CategoryNotify,
			Icon: "Bell", Description: "Call a webhook URL",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Response", DataType: "object"}},
		},
		{
			Type: NodeNotification, Label: "Notify", Category: CategoryNotify,
			Icon: "Bell", Description: "Send a notification",
			InputPorts: []PortDef{{ID: "in", Label: "Input", DataType: "any"}},
			OutputPorts: []PortDef{{ID: "out", Label: "Sent", DataType: "object"}},
		},
	}
}

// FindNodeDef returns the NodeDef for a given node type.
func FindNodeDef(t NodeType) *NodeDef {
	for _, def := range NodePalette() {
		if def.Type == t {
			return &def
		}
	}
	return nil
}
