package devserver

import (
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

var luckableWorkspacePackages = []string{"data", "types", "dashboard-kit", "ui"}

// dashboardKitRuntimeDeps are npm packages required by @luckable/dashboard-kit but not
// copied by linkLuckablePackage (copyTree skips node_modules).
var dashboardKitRuntimeDeps = []string{
	"lucide-react@^0.525.0",
	"react-grid-layout@^1.5.1",
	"react-resizable@^3.0.0",
}

// dashboardKitRuntimeDepNames are the package names checked before auto-install.
var dashboardKitRuntimeDepNames = []string{
	"lucide-react",
	"react-grid-layout",
	"react-resizable",
}

// LinkDataPackage copies @luckable workspace packages into the project's node_modules
// (and @doable/data shim).
func LinkDataPackage(projectPath, packagesDir string) error {
	if _, err := os.Stat(filepath.Join(packagesDir, "data", "package.json")); err != nil {
		return fmt.Errorf("source @luckable/data not found under %s", packagesDir)
	}
	if err := ensureDashboardKitRuntimeDeps(projectPath); err != nil {
		return err
	}
	for _, name := range luckableWorkspacePackages {
		if err := linkLuckablePackage(projectPath, packagesDir, name); err != nil {
			return err
		}
	}
	srcDir := filepath.Join(packagesDir, "data")
	shim := filepath.Join(projectPath, "node_modules", "@doable", "data")
	if err := os.RemoveAll(shim); err != nil {
		return err
	}
	if err := os.MkdirAll(shim, 0755); err != nil {
		return err
	}
	return copyTree(srcDir, shim)
}

func linkLuckablePackage(projectPath, packagesDir, name string) error {
	srcDir := filepath.Join(packagesDir, name)
	if _, err := os.Stat(filepath.Join(srcDir, "package.json")); err != nil {
		return fmt.Errorf("source @luckable/%s not found under %s", name, packagesDir)
	}
	target := filepath.Join(projectPath, "node_modules", "@luckable", name)
	if err := os.RemoveAll(target); err != nil {
		return err
	}
	if err := os.MkdirAll(target, 0755); err != nil {
		return err
	}
	return copyTree(srcDir, target)
}

func copyTree(src, dst string) error {
	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(src, path)
		if rel == "." {
			return nil
		}
		target := filepath.Join(dst, rel)
		if info.IsDir() {
			if info.Name() == "node_modules" || info.Name() == ".git" {
				return filepath.SkipDir
			}
			return os.MkdirAll(target, info.Mode())
		}
		return copyFile(path, target)
	})
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer func() { _ = out.Close() }()
	_, err = io.Copy(out, in)
	return err
}

func ensureDashboardKitRuntimeDeps(projectPath string) error {
	needInstall := false
	for _, dep := range dashboardKitRuntimeDepNames {
		if _, err := os.Stat(filepath.Join(projectPath, "node_modules", dep, "package.json")); err != nil {
			needInstall = true
			break
		}
	}
	if !needInstall {
		return nil
	}
	args := append([]string{"install", "--save"}, dashboardKitRuntimeDeps...)
	cmd := exec.Command("npm", args...)
	cmd.Dir = projectPath
	cmd.Env = append(os.Environ(), "NODE_ENV=development")
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("install dashboard-kit runtime deps: %s: %w", string(out), err)
	}
	return nil
}

func findPackagesDir() string {
	return FindPackagesDir()
}

func isPackagesDir(dir string) bool {
	if dir == "" {
		return false
	}
	_, err := os.Stat(filepath.Join(dir, "data", "package.json"))
	return err == nil
}

// findPackagesDirFrom walks upward from start (file or directory) looking for a
// packages/ tree that contains @luckable/data.
func findPackagesDirFrom(start string) string {
	dir := start
	if info, err := os.Stat(start); err == nil && !info.IsDir() {
		dir = filepath.Dir(start)
	}
	for i := 0; i < 12; i++ {
		for _, candidate := range []string{
			filepath.Join(dir, "packages"),
			filepath.Join(dir, "luckable", "packages"),
		} {
			if abs, err := filepath.Abs(candidate); err == nil && isPackagesDir(abs) {
				return abs
			}
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return ""
}

// FindPackagesDir locates the monorepo packages directory.
func FindPackagesDir() string {
	if envDir := strings.TrimSpace(os.Getenv("LUCKABLE_PACKAGES_DIR")); envDir != "" {
		if abs, err := filepath.Abs(envDir); err == nil && isPackagesDir(abs) {
			return abs
		}
	}

	if exe, err := os.Executable(); err == nil && exe != "" {
		if dir := findPackagesDirFrom(exe); dir != "" {
			return dir
		}
		// Legacy layout: binary lives in backend/ with sibling packages/.
		legacy := filepath.Join(filepath.Dir(exe), "..", "packages")
		if abs, err := filepath.Abs(legacy); err == nil && isPackagesDir(abs) {
			return abs
		}
	}

	if cwd, err := os.Getwd(); err == nil {
		if dir := findPackagesDirFrom(cwd); dir != "" {
			return dir
		}
	}

	for _, rel := range []string{"../packages", "../../packages", "../../../packages"} {
		if abs, err := filepath.Abs(rel); err == nil && isPackagesDir(abs) {
			return abs
		}
	}
	return ""
}
