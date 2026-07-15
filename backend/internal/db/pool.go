// Package db provides database connection utilities.
package db

import (
	"fmt"

	"github.com/jmoiron/sqlx"
	_ "github.com/mattn/go-sqlite3"
)

// Pool holds the database connection.
type Pool struct {
	writer *sqlx.DB
	reader *sqlx.DB
}

// NewPool opens a SQLite database with WAL mode.
func NewPool(dbPath string) (*Pool, error) {
	writer, err := sqlx.Open("sqlite3", dbPath+"?_journal_mode=WAL&_foreign_keys=on")
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	writer.SetMaxOpenConns(1)

	reader, err := sqlx.Open("sqlite3", dbPath+"?_journal_mode=WAL&_foreign_keys=on&mode=ro")
	if err != nil {
		writer.Close()
		return nil, fmt.Errorf("open read database: %w", err)
	}

	return &Pool{writer: writer, reader: reader}, nil
}

// Writer returns the write connection.
func (p *Pool) Writer() *sqlx.DB {
	return p.writer
}

// Reader returns the read connection.
func (p *Pool) Reader() *sqlx.DB {
	return p.reader
}

// Close closes all database connections.
func (p *Pool) Close() error {
	if err := p.reader.Close(); err != nil {
		_ = p.writer.Close()
		return err
	}
	return p.writer.Close()
}
