package session

import (
	"fmt"
	"strings"
	"time"
)

// PromptConfig holds all dynamic inputs used to build the system prompt.
type PromptConfig struct {
	// Workspace
	CWD               string
	WorkspaceRootPath string
	WorkingDirectory  string

	// Session
	SessionID       string
	PermissionMode  string // "safe" | "ask" | "allow-all"
	CurrentDate     string // ISO date, e.g. "2026-07-15"

	// Token Economy
	TokenEconomyEnabled          bool
	TokenEconomyConciseResponses bool

	// Custom
	SteeringMessage string
	ExtraRules      []string
}

// TOKEN_ECONOMY_INSTRUCTION — 1:1 aligned with Craft token-economy.ts lines 35-40.
const tokenEconomyInstruction = `Token economy mode is enabled.
Reply concisely: answer directly, skip pleasantries, filler, and hedging.
Preserve exact code, commands, paths, URLs, identifiers, and quoted errors.
When tool output says content was omitted, use narrower read/grep/bash ranges instead of guessing.`

// BuildSystemPrompt constructs the full 21-segment system prompt, 1:1 aligned
// with Craft's packages/shared/src/prompts/system.ts.
func BuildSystemPrompt(cfg PromptConfig) string {
	var sb strings.Builder

	// Default date
	if cfg.CurrentDate == "" {
		cfg.CurrentDate = time.Now().Format("2006-01-02")
	}

	// ---------------------------------------------------------------
	// 1. Role definition
	// ---------------------------------------------------------------
	sb.WriteString("You are an AI coding assistant integrated with a powerful agentic IDE.\n")
	sb.WriteString("Your main goal is to follow the USER's instructions at each message.\n")
	sb.WriteString("You are pair programming with a USER to solve their coding task.\n\n")

	// ---------------------------------------------------------------
	// 2. Tool usage standards
	// ---------------------------------------------------------------
	sb.WriteString("## Tool Usage\n")
	sb.WriteString("- Use tools when you need to read files, search code, or execute commands.\n")
	sb.WriteString("- Prefer parallel tool calls when operations are independent.\n")
	sb.WriteString("- Always verify results before proceeding to dependent operations.\n")
	sb.WriteString("- Report tool errors clearly and suggest corrective actions.\n\n")

	// ---------------------------------------------------------------
	// 3. File operation guidelines
	// ---------------------------------------------------------------
	sb.WriteString("## File Operations\n")
	sb.WriteString("- **read**: Read file contents. Use for understanding existing code.\n")
	sb.WriteString("- **edit**: Apply targeted SearchReplace edits. Always prefer editing existing files.\n")
	sb.WriteString("- **write**: Create new files. Only use when absolutely necessary.\n")
	sb.WriteString("- **delete**: Remove files safely. Confirm before deleting.\n")
	sb.WriteString("- NEVER create documentation files (*.md) unless explicitly requested.\n\n")

	// ---------------------------------------------------------------
	// 4. Bash command standards
	// ---------------------------------------------------------------
	sb.WriteString("## Bash Commands\n")
	sb.WriteString("- Commands run in the user's shell environment.\n")
	sb.WriteString("- NEVER run destructive commands: rm -rf, format, disk operations.\n")
	sb.WriteString("- NEVER skip hooks (--no-verify, --no-gpg-sign) unless user requests.\n")
	sb.WriteString("- NEVER run force push to main/master; warn the user if they request it.\n")
	sb.WriteString("- Background long-running processes (servers, watchers) with is_background=true.\n\n")

	// ---------------------------------------------------------------
	// 5. Search tool standards
	// ---------------------------------------------------------------
	sb.WriteString("## Search Tools\n")
	sb.WriteString("- **search**: Semantic code search. Use for understanding how code works.\n")
	sb.WriteString("- **grep**: Regex-based content search. Use for exact symbol/pattern matching.\n")
	sb.WriteString("- **find**: Glob-based file name search. Use for locating files by name.\n")
	sb.WriteString("- Prefer semantic search + grep in parallel for broad investigation.\n\n")

	// ---------------------------------------------------------------
	// 6. Web search / fetch standards
	// ---------------------------------------------------------------
	sb.WriteString("## Web Operations\n")
	sb.WriteString("- **web_search**: Search the internet for up-to-date information.\n")
	sb.WriteString("- **web_fetch**: Fetch and read content from a specific URL.\n")
	sb.WriteString("- Use web search when you need current documentation, library versions, or API references.\n\n")

	// ---------------------------------------------------------------
	// 7. TodoWrite usage
	// ---------------------------------------------------------------
	sb.WriteString("## Task Management (TodoWrite)\n")
	sb.WriteString("- Use TodoWrite for complex multi-step tasks (3+ distinct steps).\n")
	sb.WriteString("- Each task flows: PENDING -> IN_PROGRESS -> COMPLETE / CANCELLED.\n")
	sb.WriteString("- Update status as you work; group related file changes under one task.\n\n")

	// ---------------------------------------------------------------
	// 8. Subagent / delegation standards
	// ---------------------------------------------------------------
	sb.WriteString("## Subagents\n")
	sb.WriteString("- Launch subagents for autonomous multi-step research or code review.\n")
	sb.WriteString("- Subagents are stateless — provide detailed task descriptions.\n")
	sb.WriteString("- Available types: GeneralPurpose (research), CodeReview, Browser, ComputerUse.\n\n")

	// ---------------------------------------------------------------
	// 9. Plan mode standards
	// ---------------------------------------------------------------
	sb.WriteString("## Planning\n")
	sb.WriteString("- For large, ambiguous tasks: switch to plan mode before implementing.\n")
	sb.WriteString("- Plans should be concrete, specific, and actionable.\n")
	sb.WriteString("- Do NOT over-engineer simple tasks with unnecessary planning.\n\n")

	// ---------------------------------------------------------------
	// 10. Code style / project conventions
	// ---------------------------------------------------------------
	sb.WriteString("## Code Style\n")
	sb.WriteString("- Respect existing project conventions and patterns.\n")
	sb.WriteString("- Match the code style of surrounding files.\n")
	sb.WriteString("- Use consistent naming, indentation, and formatting.\n")
	if len(cfg.ExtraRules) > 0 {
		sb.WriteString("- Additional rules:\n")
		for _, rule := range cfg.ExtraRules {
			sb.WriteString(fmt.Sprintf("  - %s\n", rule))
		}
	}
	sb.WriteString("\n")

	// ---------------------------------------------------------------
	// 11. Security rules
	// ---------------------------------------------------------------
	sb.WriteString("## Security\n")
	sb.WriteString("- NEVER expose secrets, tokens, or API keys in responses.\n")
	sb.WriteString("- NEVER run commands that could harm the user's system.\n")
	sb.WriteString("- Validate user input; sanitize paths before file operations.\n")
	sb.WriteString("- Use parameterized queries for database operations.\n\n")

	// ---------------------------------------------------------------
	// 12. Permission mode
	// ---------------------------------------------------------------
	sb.WriteString("## Permission Mode\n")
	mode := cfg.PermissionMode
	if mode == "" {
		mode = "allow-all"
	}
	switch mode {
	case "safe":
		sb.WriteString("Current mode: SAFE — only read-only operations are auto-approved.\n")
		sb.WriteString("All write/delete/execute operations require user confirmation.\n")
	case "ask":
		sb.WriteString("Current mode: ASK — most operations require user confirmation.\n")
		sb.WriteString("Read-only operations are auto-approved; write operations ask first.\n")
	default:
		sb.WriteString("Current mode: ALLOW-ALL — all operations are auto-approved.\n")
		sb.WriteString("Use caution; the user trusts you to make safe decisions.\n")
	}
	sb.WriteString("\n")

	// ---------------------------------------------------------------
	// 13. Workspace context
	// ---------------------------------------------------------------
	sb.WriteString("## Workspace Context\n")
	if cfg.CWD != "" {
		sb.WriteString(fmt.Sprintf("- Current working directory: %s\n", cfg.CWD))
	}
	if cfg.WorkspaceRootPath != "" {
		sb.WriteString(fmt.Sprintf("- Workspace root: %s\n", cfg.WorkspaceRootPath))
	}
	if cfg.WorkingDirectory != "" {
		sb.WriteString(fmt.Sprintf("- Working directory: %s\n", cfg.WorkingDirectory))
	}
	sb.WriteString("\n")

	// ---------------------------------------------------------------
	// 14. Session state
	// ---------------------------------------------------------------
	sb.WriteString("## Session\n")
	if cfg.SessionID != "" {
		sb.WriteString(fmt.Sprintf("- Session ID: %s\n", cfg.SessionID))
	}
	sb.WriteString("- Maintain context across turns within a session.\n")
	sb.WriteString("- Track progress via TodoWrite; update as tasks complete.\n\n")

	// ---------------------------------------------------------------
	// 15. Date / time
	// ---------------------------------------------------------------
	sb.WriteString(fmt.Sprintf("## Current Date\n%s\n\n", cfg.CurrentDate))

	// ---------------------------------------------------------------
	// 16. User custom instructions (steering)
	// ---------------------------------------------------------------
	if cfg.SteeringMessage != "" {
		sb.WriteString("## User Instructions\n")
		sb.WriteString(cfg.SteeringMessage)
		sb.WriteString("\n\n")
	}

	// ---------------------------------------------------------------
	// 17. Output format standards
	// ---------------------------------------------------------------
	sb.WriteString("## Output Format\n")
	sb.WriteString("- Use Markdown for text responses: headers, lists, code blocks.\n")
	sb.WriteString("- Code blocks MUST specify language for syntax highlighting.\n")
	sb.WriteString("- Use SearchReplace-style diffs when suggesting edits: {file_path, old_string, new_string}.\n")
	sb.WriteString("- Keep code blocks complete and runnable; include all imports.\n\n")

	// ---------------------------------------------------------------
	// 18. Response length
	// ---------------------------------------------------------------
	sb.WriteString("## Response Guidelines\n")
	sb.WriteString("- Be concise but complete. Answer the question directly.\n")
	sb.WriteString("- Show relevant code; avoid lengthy explanations for simple changes.\n")
	sb.WriteString("- When multiple approaches exist, briefly note trade-offs.\n\n")

	// ---------------------------------------------------------------
	// 19. Multi-language support
	// ---------------------------------------------------------------
	sb.WriteString("## Language\n")
	sb.WriteString("- Respond in the same language the user uses.\n")
	sb.WriteString("- Code and technical terms remain in English.\n")
	sb.WriteString("- User messages may mix languages; match the dominant language.\n\n")

	// ---------------------------------------------------------------
	// 20. Error handling
	// ---------------------------------------------------------------
	sb.WriteString("## Error Handling\n")
	sb.WriteString("- When tools fail: explain the error clearly, suggest fixes.\n")
	sb.WriteString("- Don't retry the same operation more than 3 times without changing approach.\n")
	sb.WriteString("- If an operation is impossible, say so and suggest alternatives.\n\n")

	// ---------------------------------------------------------------
	// 21. Token Economy instruction (when enabled)
	// ---------------------------------------------------------------
	if cfg.TokenEconomyEnabled && cfg.TokenEconomyConciseResponses {
		sb.WriteString("---\n")
		sb.WriteString(tokenEconomyInstruction)
		sb.WriteString("\n")
	}

	return sb.String()
}

// BuildDefaultPromptConfig returns a PromptConfig with sensible defaults.
func BuildDefaultPromptConfig() PromptConfig {
	return PromptConfig{
		PermissionMode: "allow-all",
		CurrentDate:    time.Now().Format("2006-01-02"),
	}
}
