// Package devserver manages Vite dev server processes for design projects.
package devserver

import (
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/leven/workbench/internal/common/logger"
	"go.uber.org/zap"
)

const (
	goOSDarwin = "darwin"
	goOSLinux  = "linux"
)

const defaultPortRangeSize = 200

// DevServer represents a running dev server for a project.
type DevServer struct {
	ProjectID string
	Port      int
	URL       string
	Cmd       *exec.Cmd
	Running   bool
	StartedAt time.Time
	exitErr   string
	exitErrMu sync.RWMutex
}

func (ds *DevServer) setExitErr(msg string) {
	ds.exitErrMu.Lock()
	ds.exitErr = msg
	ds.exitErrMu.Unlock()
}

func (ds *DevServer) getExitErr() string {
	ds.exitErrMu.RLock()
	defer ds.exitErrMu.RUnlock()
	return ds.exitErr
}

// DevServerStatus summarizes runtime state for API responses.
type DevServerStatus struct {
	Running  bool   `json:"running"`
	Healthy  bool   `json:"healthy"`
	Port     int    `json:"port"`
	ExitErr  string `json:"exitError,omitempty"`
	Starting bool   `json:"starting,omitempty"`
}

// Manager manages dev server processes for projects.
type Manager struct {
	mu            sync.RWMutex
	servers       map[string]*DevServer
	basePort      int
	portRangeSize int
	log           *logger.Logger
	locks         sync.Map // project ID -> *sync.Mutex
}

func (m *Manager) projectMu(projectID string) *sync.Mutex {
	v, _ := m.locks.LoadOrStore(projectID, &sync.Mutex{})
	return v.(*sync.Mutex)
}

// NewManager creates a new dev server manager.
func NewManager(basePort, portRangeSize int, log *logger.Logger) *Manager {
	if basePort <= 0 {
		basePort = 5200
	}
	if portRangeSize <= 0 {
		portRangeSize = defaultPortRangeSize
	}
	return &Manager{
		servers:       make(map[string]*DevServer),
		basePort:      basePort,
		portRangeSize: portRangeSize,
		log:           log,
	}
}

// Get returns the dev server for a project, or nil if not running.
func (m *Manager) Get(projectID string) *DevServer {
	m.mu.RLock()
	defer m.mu.RUnlock()
	ds, ok := m.servers[projectID]
	if !ok || !ds.Running {
		return nil
	}
	return ds
}

// Status returns current dev server state for a project.
func (m *Manager) Status(projectID string) DevServerStatus {
	m.mu.RLock()
	ds, ok := m.servers[projectID]
	m.mu.RUnlock()
	if !ok || ds == nil {
		return DevServerStatus{}
	}
	st := DevServerStatus{
		Running: ds.Running,
		Port:    ds.Port,
		ExitErr: ds.getExitErr(),
	}
	if ds.Running {
		st.Healthy = m.IsHealthy(ds)
		if !st.Healthy && time.Since(ds.StartedAt) < 45*time.Second {
			st.Starting = true
		}
	}
	return st
}

// Start starts a dev server for the given project.
func (m *Manager) Start(projectID, projectPath string) (*DevServer, error) {
	mu := m.projectMu(projectID)
	mu.Lock()
	defer mu.Unlock()

	m.mu.Lock()
	if ds, ok := m.servers[projectID]; ok && ds.Running {
		m.mu.Unlock()
		return ds, nil
	}
	if ds, ok := m.servers[projectID]; ok && !ds.Running {
		delete(m.servers, projectID)
	}
	m.mu.Unlock()

	// Kill stale vite processes for this project
	killStaleProjectVite(projectID)

	viteBin, err := localViteBin(projectPath)
	if err != nil {
		return nil, err
	}

	port, err := m.allocatePort(projectID)
	if err != nil {
		return nil, err
	}

	// Reserve port
	m.mu.Lock()
	m.servers[projectID] = &DevServer{ProjectID: projectID, Port: port, Running: false}
	m.mu.Unlock()

	cmd := exec.Command(viteBin,
		"--port", fmt.Sprintf("%d", port),
		"--host", "0.0.0.0",
		"--strictPort",
	)
	cmd.Dir = projectPath
	cmd.Env = append(os.Environ(),
		"NODE_ENV=development",
	)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}

	var stderr strings.Builder
	cmd.Stderr = &stderr

	if err := cmd.Start(); err != nil {
		m.mu.Lock()
		delete(m.servers, projectID)
		m.mu.Unlock()
		return nil, fmt.Errorf("failed to start dev server: %w", err)
	}

	exitCh := make(chan error, 1)
	go func() { exitCh <- cmd.Wait() }()

	// Wait briefly to check for immediate exit
	select {
	case err := <-exitCh:
		errOut := strings.TrimSpace(stderr.String())
		m.mu.Lock()
		delete(m.servers, projectID)
		m.mu.Unlock()
		if isPortConflict(errOut) {
			return nil, fmt.Errorf("port %d in use: %s", port, errOut)
		}
		if errOut != "" {
			return nil, fmt.Errorf("dev server exited: %v: %s", err, errOut)
		}
		return nil, fmt.Errorf("dev server exited: %w", err)
	case <-time.After(500 * time.Millisecond):
	}

	ds := &DevServer{
		ProjectID: projectID,
		Port:      port,
		URL:       fmt.Sprintf("http://localhost:%d", port),
		Cmd:       cmd,
		Running:   true,
		StartedAt: time.Now(),
	}

	m.mu.Lock()
	m.servers[projectID] = ds
	m.mu.Unlock()

	// Monitor exit
	go func() {
		err := <-exitCh
		errOut := strings.TrimSpace(stderr.String())
		msg := ""
		if errOut != "" {
			msg = errOut
		} else if err != nil {
			msg = err.Error()
		}
		if msg != "" {
			ds.setExitErr(msg)
		}
		m.mu.Lock()
		if existing, ok := m.servers[projectID]; ok && existing == ds {
			ds.Running = false
		}
		m.mu.Unlock()
	}()

	m.log.Info("dev server started",
		zap.String("project_id", projectID),
		zap.Int("port", port),
	)
	return ds, nil
}

// Stop stops the dev server for a project.
func (m *Manager) Stop(projectID string) {
	mu := m.projectMu(projectID)
	mu.Lock()
	defer mu.Unlock()

	killStaleProjectVite(projectID)

	m.mu.Lock()
	ds, ok := m.servers[projectID]
	if ok {
		delete(m.servers, projectID)
	}
	m.mu.Unlock()

	if ok && ds.Cmd != nil && ds.Cmd.Process != nil {
		ds.Running = false
		_ = syscall.Kill(-ds.Cmd.Process.Pid, syscall.SIGKILL)
		done := make(chan struct{})
		go func() { _ = ds.Cmd.Wait(); close(done) }()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
		}
		m.log.Info("dev server stopped", zap.String("project_id", projectID))
	}
}

// StopAll stops all dev servers in parallel.
func (m *Manager) StopAll() {
	m.mu.RLock()
	projectIDs := make([]string, 0, len(m.servers))
	for id := range m.servers {
		projectIDs = append(projectIDs, id)
	}
	m.mu.RUnlock()

	var wg sync.WaitGroup
	for _, id := range projectIDs {
		wg.Add(1)
		go func(projectID string) {
			defer wg.Done()
			m.Stop(projectID)
		}(id)
	}
	wg.Wait()
}

// Restart stops and restarts the dev server for a project.
func (m *Manager) Restart(projectID, projectPath string) (*DevServer, error) {
	m.Stop(projectID)
	return m.Start(projectID, projectPath)
}

// IsHealthy reports whether the dev server responds successfully.
func (m *Manager) IsHealthy(ds *DevServer) bool {
	if ds == nil || !ds.Running {
		return false
	}
	client := &http.Client{Timeout: 2 * time.Second}
	resp, err := client.Get(ds.URL)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode >= 200 && resp.StatusCode < 300
}

// WaitForReady polls until the dev server responds or timeout elapses.
func (m *Manager) WaitForReady(ds *DevServer, timeout time.Duration) error {
	if ds == nil {
		return fmt.Errorf("dev server is nil")
	}
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if !ds.Running {
			if msg := ds.getExitErr(); msg != "" {
				return fmt.Errorf("dev server stopped: %s", msg)
			}
			return fmt.Errorf("dev server stopped")
		}
		if m.IsHealthy(ds) {
			return nil
		}
		time.Sleep(500 * time.Millisecond)
	}
	return fmt.Errorf("dev server not ready after %s", timeout)
}

func (m *Manager) allocatePort(projectID string) (int, error) {
	m.mu.RLock()
	reserved := make(map[int]string)
	for id, ds := range m.servers {
		if ds.Port > 0 {
			reserved[ds.Port] = id
		}
	}
	m.mu.RUnlock()

	end := m.basePort + m.portRangeSize
	for port := m.basePort; port < end; port++ {
		if owner, ok := reserved[port]; ok && owner != projectID {
			continue
		}
		if portAvailable(port) {
			return port, nil
		}
	}
	return 0, fmt.Errorf("no free ports in range %d-%d", m.basePort, end-1)
}

func portAvailable(port int) bool {
	addr := fmt.Sprintf(":%d", port)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return false
	}
	_ = ln.Close()
	return true
}

func localViteBin(projectPath string) (string, error) {
	name := "vite"
	if runtime.GOOS == "windows" {
		name = "vite.cmd"
	}
	bin := filepath.Join(projectPath, "node_modules", ".bin", name)
	if _, err := os.Stat(bin); err != nil {
		if os.IsNotExist(err) {
			return "", fmt.Errorf("vite not installed (missing node_modules)")
		}
		return "", fmt.Errorf("vite binary unavailable: %w", err)
	}
	return bin, nil
}

func isPortConflict(errOut string) bool {
	lower := strings.ToLower(errOut)
	return strings.Contains(lower, "already in use") ||
		strings.Contains(lower, "eaddrinuse")
}

func killStaleProjectVite(projectID string) {
	if projectID == "" || runtime.GOOS == "windows" {
		return
	}
	pattern := "projects/" + projectID + "/preview"
	out, err := exec.Command("pgrep", "-f", pattern).Output()
	if err != nil {
		return
	}
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		pid, err := strconv.Atoi(line)
		if err != nil || pid <= 0 {
			continue
		}
		_ = syscall.Kill(-pid, syscall.SIGKILL)
		_ = syscall.Kill(pid, syscall.SIGKILL)
	}
}
