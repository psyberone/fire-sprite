# The checks, by the words every Beamish Society repository uses. CI runs
# `make setup`, then `make lint`, `make test` and `make web`.

.DEFAULT_GOAL := help
.PHONY: help setup lint test web check

help: ## What you can run here
	@awk -F ':.*## ' '/^[a-z-]+:.*## / { printf "make %-6s %s\n", $$1, $$2 }' Makefile

setup: ## Install the exact packages in package-lock.json
	npm ci

lint: ## Type-check (there is no other linter)
	npm run typecheck

test: ## The tests for the core rules
	npm test

web: ## Build the page, serve it, and fetch the page, its scripts and the sky
	npm run build
	node tools/check_page.mjs

check: lint test web ## Everything CI runs through make
