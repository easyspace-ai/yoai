# Workbench Root Makefile
# Orchestrates backend (Go) and web app (Vite/React)

# Directories
BACKEND_DIR := backend
WEB_DIR := web

# Tools
PNPM := pnpm
MAKE := make

# Tools
BUN := bun

# Colors for terminal output
RESET := \033[0m
BOLD := \033[1m
DIM := \033[2m
GREEN := \033[32m
BLUE := \033[34m
CYAN := \033[36m
YELLOW := \033[33m

# Phase headers
define phase
	@printf "\n$(BOLD)$(BLUE)━━━ $(1) ━━━$(RESET)\n\n"
endef

# Default target
.DEFAULT_GOAL := help

.PHONY: help
help:
	@echo "Workbench - Personal Content Workbench"
	@echo ""
	@echo "Development Commands:"
	@echo "  bootstrap        Install deps and git hooks"
	@echo "  dev              Run backend + web in development mode"
	@echo "  dev-backend      Run backend in development mode"
	@echo "  dev-web          Run web app in development mode (port 37429)"
	@echo ""
	@echo "Build Commands:"
	@echo "  build            Build backend, pi-agent-server, and web app"
	@echo "  build-backend    Build backend binary"
	@echo "  build-web        Build web app for production"
	@echo "  build-pi         Build pi-agent-server"
	@echo ""
	@echo "Testing:"
	@echo "  test             Run all tests"
	@echo "  test-backend     Run backend tests"
	@echo "  test-web         Run web app tests"
	@echo ""
	@echo "Code Quality:"
	@echo "  lint             Run all linters"
	@echo "  lint-backend     Run Go linters"
	@echo "  lint-web         Run ESLint"
	@echo "  fmt              Format all code"
	@echo "  fmt-backend      Format Go code"
	@echo "  fmt-web          Format web code"
	@echo "  typecheck        Type-check web app"
	@echo ""
	@echo "Cleanup:"
	@echo "  clean            Remove all build artifacts"

#
# Development
#

.PHONY: bootstrap
bootstrap:
	@printf "$(CYAN)Installing dependencies...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) install
	@printf "$(GREEN)✓ Dependencies installed!$(RESET)\n"

.PHONY: dev
dev:
	@printf "$(CYAN)Starting development environment...$(RESET)\n"

.PHONY: dev-backend
dev-backend:
	@printf "$(CYAN)Starting backend...$(RESET)\n"
	@$(MAKE) -C $(BACKEND_DIR) run

.PHONY: dev-web
dev-web:
	@printf "$(CYAN)Starting web app on http://localhost:37429...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) dev

#
# Build
#

# Pi Agent Server directory
PI_DIR := packages/pi-agent-server

.PHONY: build
build: build-pi build-web build-backend
	@printf "\n$(GREEN)$(BOLD)✓ Build complete!$(RESET)\n"

.PHONY: build-pi
build-pi:
	@printf "$(CYAN)Building pi-agent-server...$(RESET)\n"
	@mkdir -p $(PI_DIR)/node_modules/@craft-agent
	@ln -sf ../../core $(PI_DIR)/node_modules/@craft-agent/core
	@ln -sf ../../session-tools-core $(PI_DIR)/node_modules/@craft-agent/session-tools-core
	@ln -sf ../../shared $(PI_DIR)/node_modules/@craft-agent/shared
	@cd $(PI_DIR) && $(BUN) install && $(BUN) run build
	@printf "$(GREEN)✓ pi-agent-server built!$(RESET)\n"

.PHONY: build-backend
build-backend:
	@printf "$(CYAN)Building backend...$(RESET)\n"
	@$(MAKE) -C $(BACKEND_DIR) build

.PHONY: build-web
build-web:
	@printf "$(CYAN)Building web app...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) build

#
# Testing
#

.PHONY: test
test: test-backend test-web
	@printf "\n$(GREEN)$(BOLD)✓ All tests complete!$(RESET)\n"

.PHONY: test-backend
test-backend:
	@printf "$(CYAN)Running backend tests...$(RESET)\n"
	@$(MAKE) -C $(BACKEND_DIR) test

.PHONY: test-web
test-web:
	@printf "$(CYAN)Running web app tests...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) test

#
# Code Quality
#

.PHONY: lint
lint: lint-backend lint-web
	@printf "\n$(GREEN)$(BOLD)✓ Linting complete!$(RESET)\n"

.PHONY: lint-backend
lint-backend:
	@printf "$(CYAN)Linting backend...$(RESET)\n"
	@$(MAKE) -C $(BACKEND_DIR) lint

.PHONY: lint-web
lint-web:
	@printf "$(CYAN)Linting web app...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) lint

.PHONY: fmt
fmt: fmt-backend fmt-web
	@printf "\n$(GREEN)$(BOLD)✓ Code formatting complete!$(RESET)\n"

.PHONY: fmt-backend
fmt-backend:
	@printf "$(CYAN)Formatting backend...$(RESET)\n"
	@$(MAKE) -C $(BACKEND_DIR) fmt

.PHONY: fmt-web
fmt-web:
	@printf "$(CYAN)Formatting web code...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) run format

.PHONY: typecheck
typecheck:
	@printf "$(CYAN)Type-checking web app...$(RESET)\n"
	@cd $(WEB_DIR) && $(PNPM) run typecheck

#
# Cleanup
#

.PHONY: clean
clean: clean-backend clean-web clean-pi
	@printf "\n$(GREEN)$(BOLD)✓ Cleanup complete!$(RESET)\n"

.PHONY: clean-pi
clean-pi:
	@printf "$(CYAN)Cleaning pi-agent-server artifacts...$(RESET)\n"
	@rm -rf $(PI_DIR)/dist $(PI_DIR)/node_modules

.PHONY: clean-backend
clean-backend:
	@printf "$(CYAN)Cleaning backend artifacts...$(RESET)\n"
	@$(MAKE) -C $(BACKEND_DIR) clean

.PHONY: clean-web
clean-web:
	@printf "$(CYAN)Cleaning web artifacts...$(RESET)\n"
	@rm -rf $(WEB_DIR)/dist $(WEB_DIR)/node_modules
