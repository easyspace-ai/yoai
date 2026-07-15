// Package scaffold handles project initialization from templates.
package scaffold

import (
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/leven/workbench/internal/common/logger"
	"github.com/leven/workbench/internal/design/projectdata"
	"github.com/leven/workbench/internal/design/templates"
	"github.com/leven/workbench/internal/design/visualedit"
	"go.uber.org/zap"
)

const baseTemplate = "blank"

// Manager handles project scaffolding.
type Manager struct {
	templateDir string
	log         *logger.Logger
}

// NewManager creates a new scaffold manager.
func NewManager(templateDir string, log *logger.Logger) *Manager {
	return &Manager{templateDir: templateDir, log: log}
}

// InitProject initializes a new project from the given built-in template id.
func (m *Manager) InitProject(projectPath, templateID string) error {
	tpl, err := templates.Get(templateID)
	if err != nil {
		return err
	}

	if err := m.copyTemplateTree(projectPath, tpl); err != nil {
		return err
	}

	if err := m.runNpmInstall(projectPath); err != nil {
		return fmt.Errorf("npm install: %w", err)
	}

	// Install source-annotations Vite plugin for visual editing.
	if _, err := visualedit.EnsureSourceAnnotationsPlugin(projectPath); err != nil {
		m.log.Warn("source annotations plugin install failed",
			zap.String("path", projectPath),
			zap.Error(err),
		)
		// Non-fatal: visual edit will offer to enable it on demand.
	}

	// Initialize project data layout, migrations, and dashboard seed.
	if err := projectdata.EnsureProjectData(projectPath); err != nil {
		m.log.Warn("project data initialization failed",
			zap.String("path", projectPath),
			zap.Error(err),
		)
	}

	m.log.Info("project initialized",
		zap.String("path", projectPath),
		zap.String("template", tpl.ID),
	)
	return nil
}

func (m *Manager) copyTemplateTree(projectPath string, tpl templates.Template) error {
	// First copy the base template
	baseDir := filepath.Join(m.templateDir, baseTemplate)
	if _, err := os.Stat(baseDir); os.IsNotExist(err) {
		// Fallback: create minimal vite-react project structure
		return m.createMinimalProject(projectPath)
	}

	if err := copyDir(baseDir, projectPath); err != nil {
		return fmt.Errorf("copy base template: %w", err)
	}

	// Then overlay the specific template if it exists and is different
	if tpl.ScaffoldPath != baseTemplate {
		overlayDir := filepath.Join(m.templateDir, tpl.ScaffoldPath)
		if _, err := os.Stat(overlayDir); err == nil {
			if err := copyDir(overlayDir, projectPath); err != nil {
				return fmt.Errorf("copy template overlay: %w", err)
			}
		}
	}

	return nil
}

func (m *Manager) createMinimalProject(projectPath string) error {
	srcDir := filepath.Join(projectPath, "src")
	if err := os.MkdirAll(srcDir, 0o755); err != nil {
		return err
	}

	// package.json
	pkgJSON := `{
  "name": "design-project",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "tailwindcss": "^4.0.0",
    "typescript": "~5.5.0",
    "vite": "^5.4.0"
  }
}
`
	if err := os.WriteFile(filepath.Join(projectPath, "package.json"), []byte(pkgJSON), 0o644); err != nil {
		return err
	}

	// vite.config.ts
	viteConfig := `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
`
	if err := os.WriteFile(filepath.Join(projectPath, "vite.config.ts"), []byte(viteConfig), 0o644); err != nil {
		return err
	}

	// tsconfig.json
	tsconfig := `{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
`
	if err := os.WriteFile(filepath.Join(projectPath, "tsconfig.json"), []byte(tsconfig), 0o644); err != nil {
		return err
	}

	// index.html
	indexHTML := `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Design Project</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
	if err := os.WriteFile(filepath.Join(projectPath, "index.html"), []byte(indexHTML), 0o644); err != nil {
		return err
	}

	// src/main.tsx
	mainTSX := `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
`
	if err := os.WriteFile(filepath.Join(srcDir, "main.tsx"), []byte(mainTSX), 0o644); err != nil {
		return err
	}

	// src/App.tsx
	appTSX := `function App() {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-violet-600 to-sky-600 bg-clip-text text-transparent">
          Design Project
        </h1>
        <p className="text-muted-foreground">
          Start editing <code className="bg-muted px-1.5 py-0.5 rounded text-sm">src/App.tsx</code>
        </p>
      </div>
    </div>
  )
}

export default App
`
	if err := os.WriteFile(filepath.Join(srcDir, "App.tsx"), []byte(appTSX), 0o644); err != nil {
		return err
	}

	// src/index.css
	indexCSS := `@import "tailwindcss";

:root {
  --background: oklch(0.985 0.005 280);
  --foreground: oklch(0.2 0.02 280);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.2 0.02 280);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.2 0.02 280);
  --primary: oklch(0.55 0.22 280);
  --primary-foreground: oklch(0.98 0.01 280);
  --secondary: oklch(0.96 0.01 280);
  --secondary-foreground: oklch(0.25 0.02 280);
  --muted: oklch(0.96 0.008 280);
  --muted-foreground: oklch(0.5 0.02 280);
  --accent: oklch(0.62 0.18 250);
  --accent-foreground: oklch(0.98 0 0);
  --destructive: oklch(0.58 0.22 27);
  --border: oklch(0.9 0.01 280);
  --input: oklch(0.9 0.01 280);
  --ring: oklch(0.65 0.15 280);
  --radius: 0.5rem;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
}

body {
  background-image: radial-gradient(ellipse 80% 60% at 50% -20%, oklch(0.92 0.04 280 / 0.5), transparent);
}
`
	if err := os.WriteFile(filepath.Join(srcDir, "index.css"), []byte(indexCSS), 0o644); err != nil {
		return err
	}

	return nil
}

func (m *Manager) runNpmInstall(projectPath string) error {
	m.log.Info("running npm install", zap.String("path", projectPath))
	cmd := exec.Command("npm", "install", "--legacy-peer-deps")
	cmd.Dir = projectPath
	cmd.Env = append(os.Environ(), "NODE_ENV=development")
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("npm install failed: %s: %w", string(output), err)
	}
	return nil
}

// ResolveTemplateDir locates the directory containing design templates.
func ResolveTemplateDir(homeDir string) string {
	if env := os.Getenv("DESIGN_TEMPLATES_DIR"); env != "" {
		return env
	}

	// Look in homeDir/resources/design-templates first
	candidates := []string{
		filepath.Join(homeDir, "resources", "design-templates"),
		filepath.Join(homeDir, "templates", "design"),
		"resources/design-templates",
	}

	for _, dir := range candidates {
		abs, err := filepath.Abs(dir)
		if err != nil {
			continue
		}
		if info, err := os.Stat(abs); err == nil && info.IsDir() {
			return abs
		}
	}

	return filepath.Join(homeDir, "resources", "design-templates")
}

func copyDir(src, dst string) error {
	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(src, path)
		target := filepath.Join(dst, rel)
		if info.IsDir() {
			return os.MkdirAll(target, info.Mode())
		}
		return copyFile(path, target)
	})
}

func copyFile(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, in)
	return err
}
