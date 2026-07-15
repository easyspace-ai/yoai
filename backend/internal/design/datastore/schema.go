package datastore

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

// Column describes a table column.
type Column struct {
	Name       string `json:"name"`
	Type       string `json:"type"`
	Nullable   bool   `json:"nullable"`
	PrimaryKey bool   `json:"primaryKey"`
	Default    string `json:"default,omitempty"`
}

// Index describes a table index.
type Index struct {
	Name    string   `json:"name"`
	Columns []string `json:"columns"`
	Unique  bool     `json:"unique"`
}

// TableSchema describes one user table.
type TableSchema struct {
	Name       string   `json:"name"`
	Columns    []Column `json:"columns"`
	Indexes    []Index  `json:"indexes"`
	RowCount   int64    `json:"rowCount"`
	Policies   []string `json:"policies,omitempty"`
	RLSEnabled bool     `json:"rlsEnabled"`
}

// SchemaResult is returned by schema introspection.
type SchemaResult struct {
	Tables []TableSchema `json:"tables"`
}

// IntrospectSchema reads catalog metadata from the project SQLite database.
func IntrospectSchema(ctx context.Context, db *sql.DB) (*SchemaResult, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT name FROM sqlite_master
		WHERE type = 'table'
		  AND name NOT LIKE 'sqlite_%'
		  AND name NOT LIKE '_luckable_%'
		ORDER BY name
	`)
	if err != nil {
		return nil, fmt.Errorf("list tables: %w", err)
	}
	defer func() { _ = rows.Close() }()

	var tableNames []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		tableNames = append(tableNames, name)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	var tables []TableSchema
	for _, name := range tableNames {
		t, err := introspectTable(ctx, db, name)
		if err != nil {
			return nil, err
		}
		tables = append(tables, t)
	}
	if tables == nil {
		tables = []TableSchema{}
	}
	return &SchemaResult{Tables: tables}, nil
}

func introspectTable(ctx context.Context, db *sql.DB, name string) (TableSchema, error) {
	t := TableSchema{Name: name, Indexes: []Index{}, Policies: []string{}}

	colRows, err := db.QueryContext(ctx, fmt.Sprintf("PRAGMA table_info(%q)", name))
	if err != nil {
		return t, fmt.Errorf("table_info %s: %w", name, err)
	}
	defer func() { _ = colRows.Close() }()

	for colRows.Next() {
		var cid int
		var colName, colType, dfltValue sql.NullString
		var notNull, pk int
		if err := colRows.Scan(&cid, &colName, &colType, &notNull, &dfltValue, &pk); err != nil {
			return t, err
		}
		t.Columns = append(t.Columns, Column{
			Name:       colName.String,
			Type:       colType.String,
			Nullable:   notNull == 0,
			PrimaryKey: pk == 1,
			Default:    dfltValue.String,
		})
	}
	if err := colRows.Err(); err != nil {
		return t, err
	}

	idxRows, err := db.QueryContext(ctx, fmt.Sprintf("PRAGMA index_list(%q)", name))
	if err != nil {
		return t, fmt.Errorf("index_list %s: %w", name, err)
	}
	defer func() { _ = idxRows.Close() }()

	type idxEntry struct {
		name   string
		unique bool
	}
	var indexes []idxEntry
	for idxRows.Next() {
		var seq int
		var idxName string
		var unique int
		var origin, partial sql.NullString
		if err := idxRows.Scan(&seq, &idxName, &unique, &origin, &partial); err != nil {
			return t, err
		}
		if strings.HasPrefix(idxName, "sqlite_autoindex") {
			continue
		}
		indexes = append(indexes, idxEntry{name: idxName, unique: unique == 1})
	}
	if err := idxRows.Err(); err != nil {
		return t, err
	}

	for _, idx := range indexes {
		cols, err := indexColumns(ctx, db, idx.name)
		if err != nil {
			return t, err
		}
		t.Indexes = append(t.Indexes, Index{
			Name:    idx.name,
			Columns: cols,
			Unique:  idx.unique,
		})
	}

	var count int64
	if err := db.QueryRowContext(ctx, fmt.Sprintf(`SELECT COUNT(*) FROM %q`, name)).Scan(&count); err == nil {
		t.RowCount = count
	}

	return t, nil
}

func indexColumns(ctx context.Context, db *sql.DB, indexName string) ([]string, error) {
	rows, err := db.QueryContext(ctx, fmt.Sprintf("PRAGMA index_info(%q)", indexName))
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	var cols []string
	for rows.Next() {
		var seqno, cid int
		var name sql.NullString
		if err := rows.Scan(&seqno, &cid, &name); err != nil {
			return nil, err
		}
		if name.Valid {
			cols = append(cols, name.String)
		}
	}
	return cols, rows.Err()
}
