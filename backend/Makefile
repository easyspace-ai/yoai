.PHONY: deps build test lint fmt run clean

# Default target
.DEFAULT_GOAL := build

# Run development server
run:
	@go run ./cmd/server/

# Build backend binary
build:
	@go build -o bin/workbench ./cmd/server/

# Install dependencies
deps:
	@go mod tidy
	@go mod download

# Run tests
test:
	@go test ./internal/...

# Lint
lint:
	@golangci-lint run ./...

# Format
fmt:
	@gofmt -w .

# Clean
clean:
	@rm -rf bin/
