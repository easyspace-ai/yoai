package datastore

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"
)

// MutationResult holds the outcome of a write query.
type MutationResult struct {
	RowCount int64 `json:"rowCount"`
}

// RunMutation executes INSERT/UPDATE/DELETE against the project database.
func RunMutation(ctx context.Context, db *sql.DB, opts QueryOptions) (*MutationResult, error) {
	sqlText := strings.TrimSpace(opts.SQL)
	if sqlText == "" {
		return nil, fmt.Errorf("sql is required")
	}
	if len(sqlText) > maxSQLBytes {
		return nil, fmt.Errorf("sql exceeds %d bytes", maxSQLBytes)
	}
	if len(opts.Params) > maxParams {
		return nil, fmt.Errorf("params length exceeds %d", maxParams)
	}

	upper := strings.ToUpper(strings.Fields(sqlText)[0])
	switch upper {
	case "INSERT", "UPDATE", "DELETE":
	default:
		return nil, fmt.Errorf("only INSERT, UPDATE, DELETE are allowed")
	}

	timeout := time.Duration(opts.TimeoutMs) * time.Millisecond
	if timeout <= 0 {
		timeout = defaultTimeoutMs * time.Millisecond
	}
	qctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	res, err := db.ExecContext(qctx, sqlText, opts.Params...)
	if err != nil {
		return nil, err
	}
	count, _ := res.RowsAffected()
	return &MutationResult{RowCount: count}, nil
}
