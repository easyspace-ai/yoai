package feed

import (
	"crypto/md5"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"io"

	"github.com/mmcdole/gofeed"
)

// gofeedParser returns a new gofeed parser with our User-Agent.
func gofeedParser() *gofeed.Parser {
	fp := gofeed.NewParser()
	fp.UserAgent = "Workbench/1.0"
	return fp
}

// opmlRoot models the OPML XML structure for import.
type opmlRoot struct {
	XMLName xml.Name    `xml:"opml"`
	Body    opmlBody    `xml:"body"`
}

type opmlBody struct {
	Outlines []opmlOutline `xml:"outline"`
}

type opmlOutline struct {
	XMLURL string         `xml:"xmlUrl,attr"`
	Title  string         `xml:"title,attr"`
	Items  []opmlOutline  `xml:"outline"`
}

// parseOPML extracts feed URLs from an OPML XML reader.
func parseOPML(r io.Reader) ([]string, error) {
	var root opmlRoot
	if err := xml.NewDecoder(r).Decode(&root); err != nil {
		return nil, err
	}

	var urls []string
	var walk func([]opmlOutline)
	walk = func(outlines []opmlOutline) {
		for _, o := range outlines {
			if o.XMLURL != "" {
				urls = append(urls, o.XMLURL)
			}
			if len(o.Items) > 0 {
				walk(o.Items)
			}
		}
	}
	walk(root.Body.Outlines)

	return urls, nil
}


// makeArticleID generates a deterministic article ID from a URL and index fallback.
// Uses MD5 hash (first 12 hex chars) to produce consistent IDs for deduplication.
func makeArticleID(link, sourceURL string, index int) string {
	seed := link
	if seed == "" {
		seed = fmt.Sprintf("%s#%d", sourceURL, index)
	}
	sum := md5.Sum([]byte(seed))
	return hex.EncodeToString(sum[:])[:12]
}
