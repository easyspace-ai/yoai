package feed

import (
	"strings"

	"github.com/PuerkitoBio/goquery"
)

// allowedTags is the set of HTML tags considered safe for article content.
var allowedTags = map[string]bool{
	"p": true, "a": true, "img": true,
	"ul": true, "ol": true, "li": true,
	"pre": true, "code": true,
	"blockquote": true,
	"h1": true, "h2": true, "h3": true, "h4": true, "h5": true, "h6": true,
	"br": true, "hr": true,
	"em": true, "strong": true, "i": true, "b": true, "u": true, "s": true,
	"table": true, "thead": true, "tbody": true, "tfoot": true,
	"tr": true, "th": true, "td": true, "caption": true,
	"div": true, "span": true,
	"dl": true, "dt": true, "dd": true,
	"figure": true, "figcaption": true,
}

// SanitizeHTML strips dangerous tags and attributes from HTML content,
// keeping only safe formatting tags. This runs on the server side so the
// frontend receives already-clean HTML.
func SanitizeHTML(html string) string {
	if html == "" {
		return ""
	}

	doc, err := goquery.NewDocumentFromReader(strings.NewReader(html))
	if err != nil {
		// If parsing fails, strip all tags as a safe fallback.
		return stripAllTags(html)
	}

	var sanitize func(sel *goquery.Selection)
	sanitize = func(sel *goquery.Selection) {
		sel.Children().Each(func(i int, child *goquery.Selection) {
			tag := goquery.NodeName(child)

			if !allowedTags[tag] {
				// Replace the forbidden element with its children (unwrap).
				child.ReplaceWithSelection(child.Contents())
				return
			}

			// Remove dangerous attributes
			removeDangerousAttrs(child)

			// special handling for <a>: ensure href is safe
			if tag == "a" {
				sanitizeLink(child)
			}

			// special handling for <img>: ensure src is safe
			if tag == "img" {
				sanitizeImg(child)
			}

			// Recurse into children
			sanitize(child)
		})
	}

	sanitize(doc.Selection)

	// Get the sanitized HTML body
	out, err := doc.Find("body").Html()
	if err != nil || out == "" {
		// Try getting from the root selection
		out, err = doc.Selection.Html()
		if err != nil {
			return stripAllTags(html)
		}
	}

	return strings.TrimSpace(out)
}

// removeDangerousAttrs strips event handlers and javascript: URLs from an element.
func removeDangerousAttrs(sel *goquery.Selection) {
	var attrsToRemove []string
	for _, attr := range sel.Get(0).Attr {
		name := strings.ToLower(attr.Key)

		// Remove event handlers
		if strings.HasPrefix(name, "on") {
			attrsToRemove = append(attrsToRemove, attr.Key)
			continue
		}

		// Remove dangerous attributes
		if name == "style" || name == "id" || name == "class" {
			attrsToRemove = append(attrsToRemove, attr.Key)
			continue
		}

		// Remove javascript: and data: URLs in href/src
		val := strings.TrimSpace(strings.ToLower(attr.Val))
		if (name == "href" || name == "src") && (strings.HasPrefix(val, "javascript:") || strings.HasPrefix(val, "data:")) {
			attrsToRemove = append(attrsToRemove, attr.Key)
			continue
		}
	}
	for _, a := range attrsToRemove {
		sel.RemoveAttr(a)
	}
}

// sanitizeLink ensures <a> links are safe and have target=_blank.
func sanitizeLink(sel *goquery.Selection) {
	href, exists := sel.Attr("href")
	if !exists || href == "" {
		return
	}
	// Set security attributes
	sel.SetAttr("rel", "noopener noreferrer")
	sel.SetAttr("target", "_blank")
}

// sanitizeImg removes images without a valid src.
func sanitizeImg(sel *goquery.Selection) {
	src, exists := sel.Attr("src")
	if !exists || src == "" {
		sel.Remove()
		return
	}
	// Add loading="lazy"
	sel.SetAttr("loading", "lazy")
	// Ensure max-width
	sel.SetAttr("style", "max-width:100%;height:auto;")
}

// stripAllTags is a safe fallback that removes all HTML tags.
func stripAllTags(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	inTag := false
	for _, r := range s {
		if r == '<' {
			inTag = true
			continue
		}
		if r == '>' {
			inTag = false
			continue
		}
		if !inTag {
			b.WriteRune(r)
		}
	}
	return strings.TrimSpace(b.String())
}
