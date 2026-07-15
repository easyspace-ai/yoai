package datastore

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"
)

const (
	defaultRowCap    = 1000
	defaultTimeoutMs = 30_000
	maxSQLBytes      = 64 * 1024
	maxParams        = 100
)

// QueryResult holds rows from a SELECT-style query.
type QueryResult struct {
	Rows      []map[string]any `json:"rows"`
	RowCount  int              `json:"rowCount"`
	Fields    []string         `json:"fields"`
	Truncated bool             `json:"truncated"`
}

// QueryOptions configures query execution.
type QueryOptions struct {
	SQL       string
	Params    []any
	RowCap    int
	TimeoutMs int
}

func validateQueryInput(sqlText string, paramCount int) error {
	sqlText = strings.TrimSpace(sqlText)
	if sqlText == "" {
		return fmt.Errorf("sql is required")
	}
	if len(sqlText) > maxSQLBytes {
		return fmt.Errorf("sql exceeds %d bytes", maxSQLBytes)
	}
	if paramCount > maxParams {
		return fmt.Errorf("params length exceeds %d", maxParams)
	}
	upper := strings.ToUpper(strings.TrimSpace(sqlText))
	if !strings.HasPrefix(upper, "SELECT") && !strings.HasPrefix(upper, "WITH") {
		return fmt.Errorf("only SELECT queries are allowed")
	}
	return nil
}

func queryLimits(opts QueryOptions) (rowCap int, timeout time.Duration) {
	rowCap = opts.RowCap
	if rowCap <= 0 {
		rowCap = defaultRowCap
	}
	timeout = time.Duration(opts.TimeoutMs) * time.Millisecond
	if timeout <= 0 {
		timeout = defaultTimeoutMs * time.Millisecond
	}
	return rowCap, timeout
}

func scanQueryRows(rows *sql.Rows, rowCap int) (*QueryResult, error) {
	cols, err := rows.Columns()
	if err != nil {
		return nil, err
	}

	result := &QueryResult{
		Fields: cols,
		Rows:   []map[string]any{},
	}
	count := 0
	for rows.Next() {
		if count >= rowCap {
			result.Truncated = true
			break
		}
		vals := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		row := make(map[string]any, len(cols))
		for i, col := range cols {
			row[col] = normalizeValue(vals[i])
		}
		result.Rows = append(result.Rows, row)
		count++
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	result.RowCount = len(result.Rows)
	return result, nil
}

// RunQuery executes a read query with safety limits.
func RunQuery(ctx context.Context, db *sql.DB, opts QueryOptions) (*QueryResult, error) {
	sqlText := strings.TrimSpace(opts.SQL)
	if rewritten, ok := rewriteInlineValuesSQL(sqlText); ok {
		sqlText = rewritten
	}
	if err := validateQueryInput(sqlText, len(opts.Params)); err != nil {
		return nil, err
	}

	rowCap, timeout := queryLimits(opts)
	qctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	rows, err := db.QueryContext(qctx, sqlText, opts.Params...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	return scanQueryRows(rows, rowCap)
}

func normalizeValue(v any) any {
	switch x := v.(type) {
	case []byte:
		return string(x)
	case nil:
		return nil
	default:
		return x
	}
}
