package visualedit

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

const changeTypeText = "text"

// ApplyDirectSave applies visual-edit changes to a project source file.
func ApplyDirectSave(projectRoot string, loc SourceLocation, changes []Change) (DirectSaveResult, error) {
	result := DirectSaveResult{File: loc.File}

	filePath, err := safeProjectFile(projectRoot, loc.File)
	if err != nil {
		return result, err
	}

	content, err := os.ReadFile(filePath)
	if err != nil {
		return result, fmt.Errorf("read file: %w", err)
	}

	source := string(content)
	openStart, openEnd, tagName, selfClosing, err := locateOpeningTag(source, loc.Line, loc.Col)
	if err != nil {
		result = markAllChangesFailed(result, changes, err)
		return result, nil
	}

	modified := source
	modifiedFile := loc.File
	for _, change := range changes {
		cr, nextSource, nextFile, nextOpenStart, nextOpenEnd, nextTagName, nextSelfClosing, _ :=
			applyDirectChange(projectRoot, modified, modifiedFile, loc, openStart, openEnd, tagName, selfClosing, change)
		result.Applied = append(result.Applied, cr)
		if !cr.Success {
			result.FailedCount++
			continue
		}
		modified = nextSource
		modifiedFile = nextFile
		openStart, openEnd, tagName, selfClosing = nextOpenStart, nextOpenEnd, nextTagName, nextSelfClosing
		if nextFile != loc.File {
			result.File = nextFile
		}
	}

	if modified != source {
		writePath, err := safeProjectFile(projectRoot, loc.File)
		if err != nil {
			return result, err
		}
		if err := os.WriteFile(writePath, []byte(modified), 0644); err != nil {
			return result, fmt.Errorf("write file: %w", err)
		}
	}

	result.Success = result.FailedCount == 0
	return result, nil
}

func markAllChangesFailed(result DirectSaveResult, changes []Change, err error) DirectSaveResult {
	for _, ch := range changes {
		result.Applied = append(result.Applied, ChangeResult{
			Type:     ch.Type,
			Property: ch.Property,
			Success:  false,
			Reason:   err.Error(),
		})
	}
	result.FailedCount = len(changes)
	return result
}

func applyDirectChange(
	projectRoot, source, sourceFile string,
	loc SourceLocation,
	openStart, openEnd int,
	tagName string,
	selfClosing bool,
	change Change,
) (ChangeResult, string, string, int, int, string, bool, error) {
	cr := ChangeResult{Type: change.Type, Property: change.Property}
	switch change.Type {
	case changeTypeText:
		return applyDirectTextChange(projectRoot, source, sourceFile, loc, openStart, openEnd, tagName, selfClosing, change, cr)
	case "style":
		return applyDirectStyleChange(source, loc, openStart, openEnd, change, cr)
	default:
		cr.Success = false
		cr.Reason = "unknown change type: " + change.Type
		return cr, source, sourceFile, openStart, openEnd, tagName, selfClosing, nil
	}
}

func applyDirectTextChange(
	projectRoot, source, sourceFile string,
	loc SourceLocation,
	openStart, openEnd int,
	tagName string,
	selfClosing bool,
	change Change,
	cr ChangeResult,
) (ChangeResult, string, string, int, int, string, bool, error) {
	next, writtenFile, applyErr := applyTextChangeWithFallback(
		projectRoot, source, sourceFile, openStart, openEnd, tagName, selfClosing, change.OldText, change.NewText,
	)
	if applyErr != nil {
		cr.Success = false
		cr.Reason = applyErr.Error()
		return cr, source, sourceFile, openStart, openEnd, tagName, selfClosing, nil
	}
	if writtenFile != sourceFile {
		writePath, pathErr := safeProjectFile(projectRoot, writtenFile)
		if pathErr != nil {
			cr.Success = false
			cr.Reason = pathErr.Error()
			return cr, source, sourceFile, openStart, openEnd, tagName, selfClosing, nil
		}
		if err := os.WriteFile(writePath, []byte(next), 0644); err != nil {
			cr.Success = false
			cr.Reason = err.Error()
			return cr, source, sourceFile, openStart, openEnd, tagName, selfClosing, nil
		}
		cr.Success = true
		return cr, next, writtenFile, openStart, openEnd, tagName, selfClosing, nil
	}

	openStart, openEnd, tagName, selfClosing, err := locateOpeningTag(next, loc.Line, loc.Col)
	if err != nil {
		cr.Success = false
		cr.Reason = "re-locate after text change: " + err.Error()
		return cr, next, sourceFile, openStart, openEnd, tagName, selfClosing, nil
	}
	cr.Success = true
	return cr, next, sourceFile, openStart, openEnd, tagName, selfClosing, nil
}

func applyDirectStyleChange(
	source string,
	loc SourceLocation,
	openStart, openEnd int,
	change Change,
	cr ChangeResult,
) (ChangeResult, string, string, int, int, string, bool, error) {
	next, applyErr := applyStyleChange(source, openStart, openEnd, change.Property, change.Value)
	if applyErr != nil {
		cr.Success = false
		cr.Reason = applyErr.Error()
		return cr, source, loc.File, openStart, openEnd, "", false, nil
	}
	openStart, openEnd, tagName, selfClosing, err := locateOpeningTag(next, loc.Line, loc.Col)
	if err != nil {
		cr.Success = false
		cr.Reason = "re-locate after style change: " + err.Error()
		return cr, next, loc.File, openStart, openEnd, tagName, selfClosing, nil
	}
	cr.Success = true
	return cr, next, loc.File, openStart, openEnd, tagName, selfClosing, nil
}

func safeProjectFile(projectRoot, rel string) (string, error) {
	rel = strings.TrimSpace(rel)
	if rel == "" || strings.Contains(rel, "..") || strings.HasPrefix(rel, "/") ||
		strings.HasPrefix(rel, "\\") || strings.Contains(rel, "node_modules") {
		return "", fmt.Errorf("invalid source file path")
	}
	full := filepath.Join(projectRoot, filepath.FromSlash(rel))
	rootAbs, err := filepath.Abs(projectRoot)
	if err != nil {
		return "", err
	}
	fullAbs, err := filepath.Abs(full)
	if err != nil {
		return "", err
	}
	if fullAbs != rootAbs && !strings.HasPrefix(fullAbs, rootAbs+string(filepath.Separator)) {
		return "", fmt.Errorf("path escapes project root")
	}
	return fullAbs, nil
}

func locateOpeningTag(source string, line, col int) (openStart, openEnd int, tagName string, selfClosing bool, err error) {
	if line < 1 {
		return 0, 0, "", false, fmt.Errorf("invalid line %d", line)
	}
	lines := strings.Split(source, "\n")
	if line > len(lines) {
		return 0, 0, "", false, fmt.Errorf("line %d out of range", line)
	}

	targetLine := lines[line-1]
	if col < 0 {
		col = 0
	}
	if col > len(targetLine) {
		col = len(targetLine)
	}

	lineOffset := lineOffsetBefore(lines, line)
	bestLocal, err := findOpeningTagLocal(targetLine, line, col)
	if err != nil {
		return 0, 0, "", false, err
	}

	openStart = lineOffset + bestLocal
	name, _ := parseTagName(source[openStart+1:])
	tagName = name

	end, selfClosing, scanErr := scanOpeningTagEnd(source, openStart)
	if scanErr != nil {
		return 0, 0, "", false, scanErr
	}
	return openStart, end, tagName, selfClosing, nil
}

func lineOffsetBefore(lines []string, line int) int {
	offset := 0
	for i := 0; i < line-1; i++ {
		offset += len(lines[i]) + 1
	}
	return offset
}

func findOpeningTagLocal(targetLine string, line, col int) (int, error) {
	bestLocal := -1
	for i := 0; i <= col && i < len(targetLine); i++ {
		if !isOpeningTagAt(targetLine, i) {
			continue
		}
		rest := targetLine[i+1:]
		name, ok := parseTagName(rest)
		if !ok || isGenericTypeParam(name, rest[len(name):]) {
			continue
		}
		bestLocal = i
	}
	if bestLocal < 0 {
		return 0, fmt.Errorf("no JSX opening tag at %d:%d", line, col)
	}
	return bestLocal, nil
}

func isOpeningTagAt(line string, i int) bool {
	if line[i] != '<' {
		return false
	}
	if i+1 < len(line) && line[i+1] == '/' {
		return false
	}
	return i == 0 || !isWordChar(line[i-1])
}

func applyTextChangeWithFallback(projectRoot, source, sourceFile string, openStart, openEnd int, tagName string, selfClosing bool, oldText, newText string) (modified, writtenFile string, err error) {
	if selfClosing {
		return source, "", fmt.Errorf("self-closing element has no text content")
	}
	if oldText == newText {
		return source, sourceFile, nil
	}

	innerStart := openEnd
	innerEnd, err := findMatchingClose(source, openEnd, tagName)
	if err != nil {
		return source, "", err
	}

	inner := source[innerStart:innerEnd]
	trimmed := strings.TrimSpace(inner)
	if trimmed == "" {
		return source, "", fmt.Errorf("element has no text content")
	}

	if propName, ok := jsxExpressionIdent(trimmed); ok {
		componentName := findExportedComponentName(source)
		if componentName == "" {
			return source, "", fmt.Errorf("text is prop %q — could not determine component name", propName)
		}
		callSiteFile, next, applyErr := applyCallSitePropText(projectRoot, componentName, propName, oldText, newText)
		if applyErr != nil {
			return source, "", applyErr
		}
		return next, callSiteFile, nil
	}

	next, applyErr := applyTextChange(source, openStart, openEnd, tagName, selfClosing, oldText, newText)
	return next, sourceFile, applyErr
}

func jsxExpressionIdent(trimmed string) (string, bool) {
	trimmed = strings.TrimSpace(trimmed)
	if !strings.HasPrefix(trimmed, "{") || !strings.HasSuffix(trimmed, "}") {
		return "", false
	}
	inner := strings.TrimSpace(trimmed[1 : len(trimmed)-1])
	if inner == "" || strings.ContainsAny(inner, "().[]\"'`") {
		return "", false
	}
	return inner, true
}

func findExportedComponentName(source string) string {
	patterns := []*regexp.Regexp{
		regexp.MustCompile(`export\s+(?:const|function)\s+([A-Z][A-Za-z0-9_]*)`),
		regexp.MustCompile(`export\s+default\s+function\s+([A-Z][A-Za-z0-9_]*)`),
	}
	for _, re := range patterns {
		if m := re.FindStringSubmatch(source); len(m) > 1 {
			return m[1]
		}
	}
	return ""
}

func applyCallSitePropText(projectRoot, componentName, propName, oldText, newText string) (relFile, modified string, err error) {
	srcRoot := filepath.Join(projectRoot, "src")
	var files []string
	walkErr := filepath.WalkDir(srcRoot, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		if strings.HasSuffix(path, ".tsx") || strings.HasSuffix(path, ".jsx") {
			files = append(files, path)
		}
		return nil
	})
	if walkErr != nil {
		return "", "", fmt.Errorf("search call sites: %w", walkErr)
	}
	replacements := buildPropReplacements(propName, oldText, newText)

	for _, abs := range files {
		data, readErr := os.ReadFile(abs)
		if readErr != nil {
			continue
		}
		text := string(data)
		if !strings.Contains(text, componentName) {
			continue
		}
		updated := text
		changed := false
		for _, pair := range replacements {
			if strings.Contains(updated, pair.old) {
				updated = strings.ReplaceAll(updated, pair.old, pair.new)
				changed = true
			}
		}
		if changed {
			rel, relErr := filepath.Rel(projectRoot, abs)
			if relErr != nil {
				return "", "", relErr
			}
			return filepath.ToSlash(rel), updated, nil
		}
	}

	return "", "", fmt.Errorf("could not find %s prop %q=%q at a call site — edit the prop in source or use Chat", componentName, propName, oldText)
}

type propReplacement struct {
	old string
	new string
}

func buildPropReplacements(propName, oldText, newText string) []propReplacement {
	escaped := strings.ReplaceAll(oldText, `"`, `\"`)
	return []propReplacement{
		{old: propName + `="` + oldText + `"`, new: propName + `="` + newText + `"`},
		{old: propName + `='` + oldText + `'`, new: propName + `='` + newText + `'`},
		{old: propName + `={"` + oldText + `"}`, new: propName + `={"` + newText + `"}`},
		{old: propName + `={'` + oldText + `'}`, new: propName + `={'` + newText + `'}`},
		{old: propName + "={`" + oldText + "`}", new: propName + "={`" + newText + "`}"},
		{old: propName + `="` + escaped + `"`, new: propName + `="` + newText + `"`},
	}
}

func applyTextChange(source string, openStart, openEnd int, tagName string, selfClosing bool, oldText, newText string) (string, error) {
	if selfClosing {
		return source, fmt.Errorf("self-closing element has no text content")
	}
	if oldText == newText {
		return source, nil
	}

	innerStart := openEnd
	innerEnd, err := findMatchingClose(source, openEnd, tagName)
	if err != nil {
		return source, err
	}

	inner := source[innerStart:innerEnd]
	trimmed := strings.TrimSpace(inner)
	if trimmed == "" {
		return source, fmt.Errorf("element has no text content")
	}

	idx := strings.Index(trimmed, oldText)
	if idx < 0 {
		// Try matching full inner trimmed text when oldText is a prefix of visible text.
		if strings.Contains(trimmed, oldText) {
			idx = strings.Index(trimmed, oldText)
		} else {
			return source, fmt.Errorf("could not find text %q in element", oldText)
		}
	}

	trimmedIdx := strings.Index(inner, trimmed)
	if trimmedIdx < 0 {
		return source, fmt.Errorf("could not find text %q in element", oldText)
	}
	leading := inner[:trimmedIdx]
	trailing := inner[trimmedIdx+len(trimmed):]
	updatedInner := leading + trimmed[:idx] + newText + trimmed[idx+len(oldText):] + trailing

	return source[:innerStart] + updatedInner + source[innerEnd:], nil
}

func applyStyleChange(source string, openStart, openEnd int, property, value string) (string, error) {
	if property == "" {
		return source, fmt.Errorf("style property required")
	}
	tag := source[openStart:openEnd]
	jsxProp := cssToJSXProperty(property)

	if strings.Contains(tag, "style={{") || strings.Contains(tag, "style={") {
		nextTag, ok := updateExistingStyle(tag, jsxProp, value)
		if ok {
			return source[:openStart] + nextTag + source[openEnd:], nil
		}
	}

	insert := fmt.Sprintf(` style={{ %s: %q }}`, jsxProp, value)
	insertAt := styleInsertIndex(tag)
	if insertAt <= 0 {
		return source, fmt.Errorf("could not parse opening tag")
	}
	newTag := tag[:insertAt] + insert + tag[insertAt:]
	return source[:openStart] + newTag + source[openEnd:], nil
}

func styleInsertIndex(tag string) int {
	switch {
	case strings.HasSuffix(strings.TrimSpace(tag), "/"):
		return strings.LastIndex(tag, "/")
	default:
		return strings.LastIndex(tag, ">")
	}
}

func updateExistingStyle(tag, jsxProp, value string) (string, bool) {
	styleIdx := strings.Index(tag, "style={{")
	if styleIdx < 0 {
		styleIdx = strings.Index(tag, "style={")
	}
	if styleIdx < 0 {
		return tag, false
	}
	closeIdx := strings.Index(tag[styleIdx:], "}}")
	if closeIdx < 0 {
		return tag, false
	}
	closeIdx += styleIdx
	inner := tag[styleIdx:closeIdx]
	propPattern := jsxProp + `:`
	if strings.Contains(inner, propPattern) {
		// Replace existing property value (simple regex-free scan).
		replaced := replaceStyleProp(inner, jsxProp, value)
		return tag[:styleIdx] + replaced + tag[closeIdx:], true
	}
	// Append property before closing }}
	insert := fmt.Sprintf(", %s: %q", jsxProp, value)
	return tag[:closeIdx] + insert + tag[closeIdx:], true
}

func replaceStyleProp(styleBlock, jsxProp, value string) string {
	key := jsxProp + ":"
	idx := strings.Index(styleBlock, key)
	if idx < 0 {
		return styleBlock
	}
	start := idx + len(key)
	end := start
	for end < len(styleBlock) && styleBlock[end] == ' ' {
		end++
	}
	if end < len(styleBlock) && (styleBlock[end] == '"' || styleBlock[end] == '\'') {
		quote := styleBlock[end]
		end++
		for end < len(styleBlock) && styleBlock[end] != quote {
			if styleBlock[end] == '\\' {
				end += 2
				continue
			}
			end++
		}
		if end < len(styleBlock) {
			end++
		}
	} else {
		for end < len(styleBlock) && styleBlock[end] != ',' && styleBlock[end] != '}' {
			end++
		}
	}
	return styleBlock[:start] + fmt.Sprintf(" %q", value) + styleBlock[end:]
}

func findMatchingClose(source string, afterOpen int, tagName string) (int, error) {
	closeTag := "</" + tagName
	searchFrom := afterOpen
	depth := 1
	openPattern := "<" + tagName
	for depth > 0 && searchFrom < len(source) {
		nextOpen := strings.Index(source[searchFrom:], openPattern)
		nextClose := strings.Index(source[searchFrom:], closeTag)
		if nextClose < 0 {
			return 0, fmt.Errorf("closing tag </%s> not found", tagName)
		}
		if nextOpen >= 0 && nextOpen < nextClose {
			// Ensure it's a real opening tag, not a substring match.
			absOpen := searchFrom + nextOpen
			if isTagBoundary(source, absOpen, tagName) {
				depth++
			}
			searchFrom = absOpen + len(openPattern)
			continue
		}
		absClose := searchFrom + nextClose
		if !isCloseTag(source, absClose, tagName) {
			searchFrom = absClose + len(closeTag)
			continue
		}
		depth--
		if depth == 0 {
			return absClose, nil
		}
		searchFrom = absClose + len(closeTag)
	}
	return 0, fmt.Errorf("closing tag </%s> not found", tagName)
}

func isCloseTag(source string, ltIdx int, tagName string) bool {
	if ltIdx < 0 || ltIdx+2 >= len(source) || source[ltIdx] != '<' || source[ltIdx+1] != '/' {
		return false
	}
	after := ltIdx + 2
	if after+len(tagName) > len(source) {
		return false
	}
	if source[after:after+len(tagName)] != tagName {
		return false
	}
	next := after + len(tagName)
	if next >= len(source) {
		return true
	}
	ch := source[next]
	return ch == ' ' || ch == '>' || ch == '\n' || ch == '\t'
}

func isTagBoundary(source string, ltIdx int, tagName string) bool {
	if ltIdx < 0 || source[ltIdx] != '<' {
		return false
	}
	after := ltIdx + 1
	if after < len(source) && source[after] == '/' {
		after++
	}
	if after+len(tagName) > len(source) {
		return false
	}
	if source[after:after+len(tagName)] != tagName {
		return false
	}
	next := after + len(tagName)
	if next >= len(source) {
		return true
	}
	ch := source[next]
	return ch == ' ' || ch == '>' || ch == '/' || ch == '\n' || ch == '\t' || ch == '{' || ch == '.'
}

func scanOpeningTagEnd(source string, openStart int) (end int, selfClosing bool, err error) {
	state := &tagScanState{}
	for i := openStart + 1; i < len(source); i++ {
		if done, endIdx, selfClose, scanErr := state.advance(source, i); scanErr != nil {
			return 0, false, scanErr
		} else if done {
			return endIdx, selfClose, nil
		}
	}
	return 0, false, fmt.Errorf("unterminated opening tag")
}

type tagScanState struct {
	inSingle, inDouble, inTemplate bool
	escaped                        bool
	braceDepth                     int
}

func (s *tagScanState) advance(source string, i int) (done bool, end int, selfClosing bool, err error) {
	ch := source[i]
	if s.escaped {
		s.escaped = false
		return false, 0, false, nil
	}
	if ch == '\\' && (s.inSingle || s.inDouble || s.inTemplate) {
		s.escaped = true
		return false, 0, false, nil
	}
	if s.handleQuote(ch) {
		return false, 0, false, nil
	}
	if s.inSingle || s.inDouble || s.inTemplate {
		return false, 0, false, nil
	}
	return s.advanceOutsideQuotes(source, i)
}

func (s *tagScanState) advanceOutsideQuotes(source string, i int) (done bool, end int, selfClosing bool, err error) {
	ch := source[i]
	switch ch {
	case '{':
		s.braceDepth++
	case '}':
		if s.braceDepth > 0 {
			s.braceDepth--
		}
	case '>':
		if s.braceDepth != 0 {
			return false, 0, false, nil
		}
		if i > 0 && source[i-1] == '/' {
			return true, i + 1, true, nil
		}
		return true, i + 1, false, nil
	}
	return false, 0, false, nil
}

func (s *tagScanState) handleQuote(ch byte) bool {
	switch {
	case !s.inDouble && !s.inTemplate && ch == '\'':
		s.inSingle = !s.inSingle
		return true
	case !s.inSingle && !s.inTemplate && ch == '"':
		s.inDouble = !s.inDouble
		return true
	case !s.inSingle && !s.inDouble && ch == '`':
		s.inTemplate = !s.inTemplate
		return true
	default:
		return false
	}
}

func parseTagName(rest string) (string, bool) {
	if len(rest) == 0 {
		return "", false
	}
	i := 0
	switch {
	case rest[0] >= 'A' && rest[0] <= 'Z':
		for i < len(rest) && isTagNameChar(rest[i]) {
			i++
		}
	case rest[0] >= 'a' && rest[0] <= 'z':
		for i < len(rest) && (isTagNameChar(rest[i]) || rest[i] == '-') {
			i++
		}
	default:
		return "", false
	}
	if i == 0 {
		return "", false
	}
	return rest[:i], true
}

func isTagNameChar(b byte) bool {
	return (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') || b == '.' || b == '_'
}

func isWordChar(b byte) bool {
	return (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') || b == '_'
}

func isGenericTypeParam(name, after string) bool {
	if len(name) != 1 || name[0] < 'A' || name[0] > 'Z' {
		return false
	}
	if len(after) == 0 {
		return false
	}
	switch after[0] {
	case '>', ',':
		return true
	}
	trimmed := strings.TrimLeft(after, " ")
	if strings.HasPrefix(trimmed, "extends ") || strings.HasPrefix(trimmed, "keyof ") ||
		strings.HasPrefix(trimmed, "infer ") || strings.HasPrefix(trimmed, "=") {
		return true
	}
	return false
}

func cssToJSXProperty(property string) string {
	if !strings.Contains(property, "-") {
		return property
	}
	parts := strings.Split(property, "-")
	out := parts[0]
	for _, p := range parts[1:] {
		if p == "" {
			continue
		}
		out += strings.ToUpper(p[:1]) + p[1:]
	}
	return out
}
