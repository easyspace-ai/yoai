package datastore

import (
	"fmt"
	"strings"
	"unicode"
)

// rewriteInlineValuesSQL converts PostgreSQL-style `FROM (VALUES ...) AS t(cols)`
// into SQLite-compatible UNION ALL subqueries used by dashboard catalog panels.
func rewriteInlineValuesSQL(sql string) (string, bool) {
	fromIdx := indexFold(sql, "from (values")
	if fromIdx < 0 {
		return sql, false
	}

	subqueryOpen := fromIdx + len("from ")
	if subqueryOpen >= len(sql) || sql[subqueryOpen] != '(' {
		return sql, false
	}
	afterOpen := skipSpace(sql, subqueryOpen+1)
	if !hasFoldPrefix(sql[afterOpen:], "values") {
		return sql, false
	}
	tupleRegionStart := skipSpace(sql, afterOpen+len("values"))
	if tupleRegionStart >= len(sql) || sql[tupleRegionStart] != '(' {
		return sql, false
	}

	subqueryClose, ok := matchClosingParen(sql, subqueryOpen)
	if !ok {
		return sql, false
	}

	aliasStart := skipSpace(sql, subqueryClose+1)
	if aliasStart >= len(sql) || !hasFoldPrefix(sql[aliasStart:], "as ") {
		return sql, false
	}
	aliasStart += len("as ")
	aliasStart = skipSpace(sql, aliasStart)

	aliasName, aliasEnd := readIdent(sql, aliasStart)
	if aliasName == "" {
		return sql, false
	}
	aliasEnd = skipSpace(sql, aliasEnd)
	if aliasEnd >= len(sql) || sql[aliasEnd] != '(' {
		return sql, false
	}
	colsEnd, ok := matchClosingParen(sql, aliasEnd)
	if !ok {
		return sql, false
	}
	columns := splitCSV(strings.TrimSpace(sql[aliasEnd+1 : colsEnd]))
	if len(columns) == 0 {
		return sql, false
	}

	tuples, err := parseValueTuples(sql[tupleRegionStart:subqueryClose])
	if err != nil || len(tuples) == 0 {
		return sql, false
	}

	unionParts := make([]string, 0, len(tuples))
	for i, tuple := range tuples {
		if len(tuple) != len(columns) {
			return sql, false
		}
		if i == 0 {
			parts := make([]string, len(columns))
			for j, col := range columns {
				parts[j] = fmt.Sprintf("%s AS %s", strings.TrimSpace(tuple[j]), col)
			}
			unionParts = append(unionParts, "SELECT "+strings.Join(parts, ", "))
			continue
		}
		unionParts = append(unionParts, "UNION ALL SELECT "+strings.Join(tuple, ", "))
	}

	replacement := fmt.Sprintf("FROM (%s) AS %s", strings.Join(unionParts, " "), aliasName)
	rewritten := sql[:fromIdx] + replacement + sql[colsEnd+1:]
	return rewritten, true
}

func parseValueTuples(body string) ([][]string, error) {
	body = strings.TrimSpace(body)
	if body == "" {
		return nil, fmt.Errorf("empty values body")
	}
	var tuples [][]string
	i := 0
	for i < len(body) {
		i = skipSpace(body, i)
		if i >= len(body) {
			break
		}
		if body[i] != '(' {
			return nil, fmt.Errorf("expected tuple at %d", i)
		}
		end, ok := matchClosingParen(body, i)
		if !ok {
			return nil, fmt.Errorf("unclosed tuple")
		}
		tuple, err := splitTupleLiterals(body[i+1 : end])
		if err != nil {
			return nil, err
		}
		tuples = append(tuples, tuple)
		i = skipSpace(body, end+1)
		if i < len(body) {
			if body[i] != ',' {
				return nil, fmt.Errorf("expected comma between tuples")
			}
			i++
		}
	}
	return tuples, nil
}

func splitTupleLiterals(inner string) ([]string, error) {
	inner = strings.TrimSpace(inner)
	if inner == "" {
		return nil, nil
	}
	var parts []string
	start := 0
	depth := 0
	inSingle := false
	inDouble := false
	for i := 0; i < len(inner); i++ {
		ch := inner[i]
		switch {
		case ch == '\'' && !inDouble:
			if inSingle && i+1 < len(inner) && inner[i+1] == '\'' {
				i++
				continue
			}
			inSingle = !inSingle
		case ch == '"' && !inSingle:
			inDouble = !inDouble
		case inSingle || inDouble:
			continue
		case ch == '(':
			depth++
		case ch == ')':
			depth--
		case ch == ',' && depth == 0:
			parts = append(parts, strings.TrimSpace(inner[start:i]))
			start = i + 1
		}
	}
	parts = append(parts, strings.TrimSpace(inner[start:]))
	if inSingle || inDouble {
		return nil, fmt.Errorf("unclosed string literal")
	}
	return parts, nil
}

func matchClosingParen(s string, openIdx int) (int, bool) {
	if openIdx >= len(s) || s[openIdx] != '(' {
		return 0, false
	}
	depth := 0
	inSingle := false
	inDouble := false
	for i := openIdx; i < len(s); i++ {
		ch := s[i]
		switch {
		case ch == '\'' && !inDouble:
			if inSingle && i+1 < len(s) && s[i+1] == '\'' {
				i++
				continue
			}
			inSingle = !inSingle
		case ch == '"' && !inSingle:
			inDouble = !inDouble
		case inSingle || inDouble:
			continue
		case ch == '(':
			depth++
		case ch == ')':
			depth--
			if depth == 0 {
				return i, true
			}
		}
	}
	return 0, false
}

func splitCSV(s string) []string {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	var cols []string
	start := 0
	for i := 0; i < len(s); i++ {
		if s[i] == ',' {
			cols = append(cols, strings.TrimSpace(s[start:i]))
			start = i + 1
		}
	}
	cols = append(cols, strings.TrimSpace(s[start:]))
	return cols
}

func readIdent(s string, start int) (string, int) {
	if start >= len(s) {
		return "", start
	}
	i := start
	for i < len(s) && (unicode.IsLetter(rune(s[i])) || unicode.IsDigit(rune(s[i])) || s[i] == '_') {
		i++
	}
	return s[start:i], i
}

func skipSpace(s string, start int) int {
	for start < len(s) && unicode.IsSpace(rune(s[start])) {
		start++
	}
	return start
}

func indexFold(s, needle string) int {
	return strings.Index(strings.ToLower(s), strings.ToLower(needle))
}

func hasFoldPrefix(s, prefix string) bool {
	return strings.HasPrefix(strings.ToLower(s), strings.ToLower(prefix))
}
