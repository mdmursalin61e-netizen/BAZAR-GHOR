$ErrorActionPreference = "Stop"

# ==========================================
# BAZAR GHOR - NEON DATABASE BACKUP
# ==========================================

$ProjectRoot = Split-Path -Parent $PSScriptRoot

$envFile = Join-Path $ProjectRoot ".env"

$backupDirectory = Join-Path $ProjectRoot "backups\database"

if (!(Test-Path $envFile)) {
    throw ".env file not found."
}

# Require a separate direct connection URL.
# Never use the application's pooled DATABASE_URL.
$databaseLine = Get-Content $envFile |
    Where-Object { $_ -match '^\s*DATABASE_BACKUP_URL\s*=' } |
    Select-Object -First 1

if (!$databaseLine) {
    throw "DATABASE_BACKUP_URL is missing from .env. Add a Direct, Unpooled Neon connection string."
}

$connectionString = (
    ($databaseLine -split '=',2)[1]
).Trim()

if (
    $connectionString.StartsWith('"') -and
    $connectionString.EndsWith('"')
) {
    $connectionString = $connectionString.Substring(
        1,
        $connectionString.Length - 2
    )
}

if (
    $connectionString.StartsWith("'") -and
    $connectionString.EndsWith("'")
) {
    $connectionString = $connectionString.Substring(
        1,
        $connectionString.Length - 2
    )
}

if ([string]::IsNullOrWhiteSpace($connectionString)) {
    throw "DATABASE_BACKUP_URL is empty."
}

# Parse connection information locally.
# The actual connection string is never printed.
try {
    $uri = [System.Uri]$connectionString
}
catch {
    throw "DATABASE_BACKUP_URL is not a valid PostgreSQL connection URL."
}

if ($uri.Scheme -notin @("postgresql","postgres")) {
    throw "Unsupported database URL scheme."
}

if ($uri.Host -match '-pooler\.') {
    throw "A pooled Neon URL was detected. Use Connect > Connection pooling OFF in Neon."
}

if (!$uri.UserInfo.Contains(":")) {
    throw "Database username or password is missing."
}

$userInfo = $uri.UserInfo

$separator = $userInfo.IndexOf(':')

$dbUser = [System.Uri]::UnescapeDataString(
    $userInfo.Substring(0,$separator)
)

$dbPassword = [System.Uri]::UnescapeDataString(
    $userInfo.Substring($separator + 1)
)

$dbHost = $uri.DnsSafeHost

$dbPort = if ($uri.Port -gt 0) {
    $uri.Port
} else {
    5432
}

$dbName = [System.Uri]::UnescapeDataString(
    $uri.AbsolutePath.TrimStart('/')
)

if (!$dbUser -or !$dbPassword -or !$dbHost -or !$dbName) {
    throw "Required database connection information is incomplete."
}

# ==========================================
# REQUIRED POSTGRESQL UTILITIES
# ==========================================

$pgDumpCommand = Get-Command pg_dump -ErrorAction SilentlyContinue
$pgRestoreCommand = Get-Command pg_restore -ErrorAction SilentlyContinue

if (!$pgDumpCommand) {
    throw "pg_dump is not installed or is missing from PATH. Install PostgreSQL command-line tools first."
}

if (!$pgRestoreCommand) {
    throw "pg_restore is not installed or is missing from PATH."
}

$pgVersion = & pg_dump --version

Write-Host "PostgreSQL backup utility found."
Write-Host $pgVersion

# ==========================================
# PREPARE PRIVATE PASSWORD FILE
# ==========================================

function Escape-PgPassValue {
    param([string]$Value)

    return $Value.Replace('\','\\').Replace(':','\:')
}

$escapedUser = Escape-PgPassValue $dbUser
$escapedPassword = Escape-PgPassValue $dbPassword
$escapedHost = Escape-PgPassValue $dbHost
$escapedDatabase = Escape-PgPassValue $dbName

$passPath = Join-Path $env:TEMP (
    "bazar-ghor-pgpass-" +
    [Guid]::NewGuid().ToString("N")
)

$passLine = (
    "$escapedHost`:$dbPort`:$escapedDatabase`:$escapedUser`:$escapedPassword"
)

[System.IO.File]::WriteAllText(
    $passPath,
    $passLine,
    [System.Text.UTF8Encoding]::new($false)
)

try {

    $identity = (
        [System.Security.Principal.WindowsIdentity]::GetCurrent()
    ).Name

    & icacls.exe $passPath /inheritance:r /grant:r "$($identity):(R)" |
        Out-Null

    if ($LASTEXITCODE -ne 0) {
        throw "Could not restrict temporary database password file permissions."
    }

    $oldPgPassFile = $env:PGPASSFILE
    $oldSslMode = $env:PGSSLMODE

    $env:PGPASSFILE = $passPath
    $env:PGSSLMODE = "require"

    try {

        # ==========================================
        # CREATE VERIFIED BACKUP
        # ==========================================

        New-Item -ItemType Directory -Path $backupDirectory -Force |
            Out-Null

        $fileName = "bazar-ghor-neon-" +
            (Get-Date -Format "yyyyMMdd-HHmmss") +
            ".dump"

        $backupFile = Join-Path $backupDirectory $fileName

        Write-Host ""
        Write-Host "Starting database backup..."
        Write-Host "Target: $backupFile"

        & pg_dump `
            --host=$dbHost `
            --port=$dbPort `
            --username=$dbUser `
            --dbname=$dbName `
            --no-password `
            --format=custom `
            --no-owner `
            --no-acl `
            --file=$backupFile `
            --verbose

        if ($LASTEXITCODE -ne 0) {

            Remove-Item $backupFile -Force -ErrorAction SilentlyContinue

            throw "Database backup failed. See the PostgreSQL error above."
        }

        # ==========================================
        # VERIFY BACKUP ARCHIVE
        # ==========================================

        if (!(Test-Path $backupFile)) {
            throw "Backup file was not created."
        }

        $file = Get-Item $backupFile

        if ($file.Length -le 0) {
            Remove-Item $backupFile -Force
            throw "Backup file is empty."
        }

        Write-Host ""
        Write-Host "Verifying backup archive..."

        $archiveList = & pg_restore --list $backupFile 2>&1

        if ($LASTEXITCODE -ne 0) {

            Remove-Item $backupFile -Force

            throw "Backup archive verification failed."
        }

        $tableCount = @(
            $archiveList |
            Where-Object { $_ -match 'TABLE DATA| TABLE ' }
        ).Count

        Write-Host ""
        Write-Host "======================================"
        Write-Host "DATABASE BACKUP COMPLETED"
        Write-Host "======================================"
        Write-Host ""
        Write-Host "File: $fileName"
        Write-Host "Size: $([math]::Round($file.Length / 1MB, 2)) MB"
        Write-Host "Archive entries: $($archiveList.Count)"
        Write-Host "Backup verification: PASSED"
        Write-Host ""
        Write-Host "The backup is stored locally."
        Write-Host "Keep this file private and secure."

    }
    finally {

        $env:PGPASSFILE = $oldPgPassFile
        $env:PGSSLMODE = $oldSslMode

    }

}
finally {

    # Remove the temporary credential file and clear sensitive variables.
    Remove-Item $passPath -Force -ErrorAction SilentlyContinue

    $dbPassword = $null
    $connectionString = $null
    $userInfo = $null
    $passLine = $null

}