// Package templates defines built-in project templates.
package templates

import (
	"fmt"
	"sort"
	"strings"
)

// Category groups templates by site type.
type Category string

const (
	CategoryDashboard Category = "dashboard"
	CategoryLanding   Category = "landing"
	CategoryAdmin     Category = "admin"
	CategoryWebsite   Category = "website"
	CategoryBlank     Category = "blank"
)

// Template describes a built-in scaffold.
type Template struct {
	ID            string   `json:"id"`
	Name          string   `json:"name"`
	NameZh        string   `json:"nameZh"`
	Description   string   `json:"description"`
	DescriptionZh string   `json:"descriptionZh"`
	Category      Category `json:"category"`
	Stack         string   `json:"stack,omitempty"`
	Thumbnail     string   `json:"thumbnail,omitempty"`
	ScaffoldPath  string   `json:"scaffoldPath"`
	PromptHints   []string `json:"promptHints"`
	Features      []string `json:"features"`
	Tags          []string `json:"tags"`
}

var builtIn = map[string]Template{
	string(CategoryDashboard): {
		ID:            string(CategoryDashboard),
		Name:          "Data Dashboard",
		NameZh:        "数据看板",
		Description:   "E-commerce / SaaS analytics dashboard.",
		DescriptionZh: "电商 / SaaS 数据看板。",
		Category:      CategoryDashboard,
		Stack:         "dashboard-kit",
		ScaffoldPath:  string(CategoryDashboard),
		PromptHints: []string{
			"Add a revenue trend chart for the last 30 days",
			"增加一个按地区拆分的销售饼图",
		},
		Features: []string{"Charts", "KPI stats", "Data tables"},
		Tags:     []string{"analytics", "charts", "ecommerce"},
	},
	string(CategoryLanding): {
		ID:            string(CategoryLanding),
		Name:          "Marketing Landing",
		NameZh:        "营销落地页",
		Description:   "Hero, features, social proof, and CTA for product marketing sites.",
		DescriptionZh: "产品营销落地页：主视觉、功能亮点、社会证明与行动号召。",
		Category:      CategoryLanding,
		ScaffoldPath:  string(CategoryLanding),
		PromptHints: []string{
			"Redesign the hero with a gradient background and two CTAs",
			"把功能区块改成三列卡片，加入图标和简短说明",
		},
		Features: []string{"Hero", "Features", "Testimonials", "CTA"},
		Tags:     []string{"marketing", "saas", "startup"},
	},
	string(CategoryAdmin): {
		ID:            string(CategoryAdmin),
		Name:          "Admin Console",
		NameZh:        "后台管理系统",
		Description:   "Back-office layout with sidebar navigation, data tables, and forms.",
		DescriptionZh: "后台管理布局：侧边栏导航、数据表格与表单页面。",
		Category:      CategoryAdmin,
		ScaffoldPath:  string(CategoryAdmin),
		PromptHints: []string{
			"Add a user management page with search, filters, and pagination",
			"新增订单列表页，支持按状态筛选和导出 CSV",
		},
		Features: []string{"Sidebar nav", "Tables", "Forms", "CRUD pages"},
		Tags:     []string{"admin", "back-office", "internal-tools"},
	},
	string(CategoryWebsite): {
		ID:            string(CategoryWebsite),
		Name:          "Multi-page Website",
		NameZh:        "多页网站",
		Description:   "General content site with home, about, blog, and contact pages.",
		DescriptionZh: "通用内容网站：首页、关于、博客与联系等多页面结构。",
		Category:      CategoryWebsite,
		ScaffoldPath:  string(CategoryWebsite),
		PromptHints: []string{
			"Add a blog listing page with card previews and tags",
			"设计关于我们页面，包含团队介绍与时间线",
		},
		Features: []string{"Multi-page", "Navigation", "Blog layout", "Contact"},
		Tags:     []string{"content", "blog", "company"},
	},
	string(CategoryBlank): {
		ID:            string(CategoryBlank),
		Name:          "Blank Starter",
		NameZh:        "空白起步",
		Description:   "Minimal Vite + React starter — best for custom pages or AI-built UI from scratch.",
		DescriptionZh: "最小 Vite + React 起步项目，适合从零搭建自定义页面。",
		Category:      CategoryBlank,
		Stack:         "vite-react",
		ScaffoldPath:  string(CategoryBlank),
		PromptHints: []string{
			"Build a todo app with local state and dark mode toggle",
			"做一个个人作品集网站，包含项目展示和联系方式",
		},
		Features: []string{"Minimal", "Flexible", "Fast scaffold"},
		Tags:     []string{"starter", "custom"},
	},
}

// DefaultID is used when no template is specified.
const DefaultID = string(CategoryBlank)

// List returns all built-in templates sorted by category then name.
func List() []Template {
	out := make([]Template, 0, len(builtIn))
	for _, t := range builtIn {
		out = append(out, t)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Category != out[j].Category {
			return out[i].Category < out[j].Category
		}
		return out[i].Name < out[j].Name
	})
	return out
}

// Get returns a template by id. Empty id resolves to DefaultID.
func Get(id string) (Template, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		id = DefaultID
	}
	t, ok := builtIn[id]
	if !ok {
		return Template{}, fmt.Errorf("unknown template: %s", id)
	}
	return t, nil
}

// PromptBlock returns AI system-prompt context for the given template.
func PromptBlock(id string) string {
	t, err := Get(id)
	if err != nil {
		return ""
	}
	var b strings.Builder
	b.WriteString("PROJECT TEMPLATE: ")
	b.WriteString(t.Name)
	b.WriteString(" (")
	b.WriteString(string(t.Category))
	b.WriteString(")\n")
	b.WriteString(t.Description)
	b.WriteString("\n")
	if t.Stack != "" {
		b.WriteString("Stack: ")
		b.WriteString(t.Stack)
		b.WriteString("\n")
	}
	b.WriteString("Suggested directions:\n")
	for _, hint := range t.PromptHints {
		b.WriteString("- ")
		b.WriteString(hint)
		b.WriteString("\n")
	}
	return strings.TrimSpace(b.String())
}
