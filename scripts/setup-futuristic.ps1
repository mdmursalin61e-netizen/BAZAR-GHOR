param(
    [string]$Branch = "feat/full-3d-futuristic-overhaul",
    [string]$CommitMessage = "ci: add futuristic storefront validation"
)

$ErrorActionPreference = "Stop"

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed: $Command $($Arguments -join ' ')"
    }
}

if (-not (Test-Path "package.json")) {
    throw "Run this script from the BAZAR GHOR repository root (package.json was not found)."
}

git rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -ne 0) {
    throw "This folder is not a Git repository."
}

$changes = git status --porcelain
if ($changes) {
    throw "Your working tree has uncommitted changes. Commit or stash them before running this script."
}

Invoke-Checked "git" @("fetch", "origin")
Invoke-Checked "git" @("switch", "main")
Invoke-Checked "git" @("pull", "--ff-only", "origin", "main")

$localBranch = git branch --list $Branch
if ($localBranch) {
    Invoke-Checked "git" @("switch", $Branch)
} else {
    Invoke-Checked "git" @("switch", "-c", $Branch)
}

Invoke-Checked "npm" @("ci")
Invoke-Checked "npm" @("run", "lint", "--if-present")
Invoke-Checked "npm" @("run", "typecheck", "--if-present")
Invoke-Checked "npm" @("run", "build")

Invoke-Checked "git" @("add", ".github/workflows/futuristic-ci.yml", "scripts/setup-futuristic.ps1")
$staged = git diff --cached --name-only
if (-not $staged) {
    Write-Host "No staged changes to commit. Validation completed successfully."
    exit 0
}

Invoke-Checked "git" @("commit", "-m", $CommitMessage)
Invoke-Checked "git" @("push", "-u", "origin", $Branch)

Write-Host "Futuristic CI setup pushed successfully."
Write-Host "Create or review the pull request from branch: $Branch"
