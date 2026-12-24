set export
set dotenv-load

read_pnpm_version := "jq -r '.devEngines.packageManager.version' package.json"

# mise needs a concrete version before the pnpm shim can run.
PN := if `command -v pnpm || true` =~ "/mise/shims/pnpm$" {
    "mise exec pnpm@" + trim_start_match(shell(read_pnpm_version), "^") + " -- pnpm"
} else {
    "pnpm"
}
PNR := PN + " run"
publish_command := PN + " publish --access public --no-git-checks"

alias z := zed
alias fmt := format
alias fmt-c := format-check
alias prep := prepare
alias i := install-modules

# List available commands
default:
    just --list --unsorted

# Print the pnpm version required by package.json
pnpm-version:
    @{{ read_pnpm_version }}

# Run all sanity checks
ready: prepare ready-tasks

# Run quality checks
quality: prepare quality-tasks

# Test package
test:
    {{ PNR }} test

# Test package with watch
test-watch:
    {{ PNR }} test:watch

# Compile package
compile:
    {{ PNR }} compile

# Preview the public package without uploading it
publish-dry-run:
    {{ publish_command }} --dry-run

# Publish package
publish:
    #!/usr/bin/env sh
    set -e

    if [ "${GITHUB_ACTIONS:-}" != "true" ] \
      || [ -z "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" ] \
      || [ -z "${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" ]
    then
      echo "❌ This package may only be published by the GitHub Actions release workflow"
      echo "Review and merge the Release Please PR to publish a new version"
      exit 1
    fi

    just compile
    {{ publish_command }}

# Format code
format:
    {{ PNR }} format

# Check code formatting
format-check:
    {{ PNR }} format:check

# Lint package
lint:
    {{ PNR }} lint

# Type check
type-check:
    {{ PNR }} type-check

# Prepare project to work with
prepare: install-modules

# Install all modules
install-modules:
    {{ PN }} i

# Install modules without updating the lockfile
install-modules-frozen:
    {{ PN }} i --frozen-lockfile

# Open project in zed
zed:
    zed .

# Open project in vscode
code:
    code .

[private]
[parallel]
ready-tasks: quality-tasks test

[private]
[parallel]
quality-tasks: format-check lint type-check
