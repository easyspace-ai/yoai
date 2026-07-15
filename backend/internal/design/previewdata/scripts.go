package previewdata

import (
	_ "embed"
	"strings"
)

//go:embed visual-edit-bridge.js
var visualEditBridgeJS string

//go:embed inspector.js
var inspectorJS string

// stripScriptWrapper removes accidental <script> wrappers from embedded JS.
func stripScriptWrapper(js string) string {
	js = strings.TrimSpace(js)
	lower := strings.ToLower(js)
	if strings.HasPrefix(lower, "<script") {
		if end := strings.Index(js, ">"); end >= 0 {
			js = js[end+1:]
		}
	}
	js = strings.TrimSpace(js)
	lower = strings.ToLower(js)
	if strings.HasSuffix(lower, "</script>") {
		js = js[:len(js)-len("</script>")]
	}
	return strings.TrimSpace(js)
}

// InjectPreviewScripts appends visual-edit and inspector scripts before </body>.
func InjectPreviewScripts(html string) string {
	tag := "<script>" + stripScriptWrapper(visualEditBridgeJS) + "</script>" +
		"<script>" + stripScriptWrapper(inspectorJS) + "</script>"
	lower := strings.ToLower(html)
	idx := strings.LastIndex(lower, "</body>")
	if idx < 0 {
		idx = strings.LastIndex(lower, "</html>")
	}
	if idx < 0 {
		return html + tag
	}
	return html[:idx] + tag + html[idx:]
}
