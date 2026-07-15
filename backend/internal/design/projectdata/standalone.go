package projectdata

import (
	"fmt"
	"os"
	"path/filepath"
)

// StandaloneDataRoot resolves the data directory for an exported standalone binary.
// Priority: explicit flag > LUCKABLE_DATA_DIR env > ./data relative to cwd.
func StandaloneDataRoot(flagValue string) (string, error) {
	dir := flagValue
	if dir == "" {
		dir = os.Getenv("LUCKABLE_DATA_DIR")
	}
	if dir == "" {
		dir = DataDirName
	}
	abs, err := filepath.Abs(dir)
	if err != nil {
		return "", fmt.Errorf("resolve data dir: %w", err)
	}
	return abs, nil
}

// StandaloneAppDBPath returns app.db inside a standalone data root.
func StandaloneAppDBPath(dataRoot string) string {
	return filepath.Join(dataRoot, AppDBFileName)
}

// StandalonePlyDBConfigPath returns plydb.json inside a standalone data root.
func StandalonePlyDBConfigPath(dataRoot string) string {
	return filepath.Join(dataRoot, PlyDBConfigName)
}
