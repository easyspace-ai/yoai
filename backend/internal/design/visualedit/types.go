package visualedit

// SourceLocation identifies a JSX element in a source file (from data-source attribute).
type SourceLocation struct {
	File string `json:"file"`
	Line int    `json:"line"`
	Col  int    `json:"col"`
}

// Change is a text or inline-style edit from the visual editor.
type Change struct {
	Type     string `json:"type"`
	OldText  string `json:"oldText,omitempty"`
	NewText  string `json:"newText,omitempty"`
	Property string `json:"property,omitempty"`
	Value    string `json:"value,omitempty"`
}

// ChangeResult reports the outcome of applying one change.
type ChangeResult struct {
	Type     string `json:"type"`
	Property string `json:"property,omitempty"`
	Success  bool   `json:"success"`
	Reason   string `json:"reason,omitempty"`
}

// DirectSaveResult is returned by ApplyDirectSave.
type DirectSaveResult struct {
	Success     bool           `json:"success"`
	File        string         `json:"file"`
	Applied     []ChangeResult `json:"applied"`
	FailedCount int            `json:"failedCount"`
}
