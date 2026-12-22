<#
.SYNOPSIS
Gate determinista de calidad y QA previo a integración en developer / PR a main.
Lee comandos desde .agents/harness/config.json para ser reutilizable en cualquier proyecto.
#>
param(
    [ValidateSet("quick", "full")]
    [string]$Gate = "quick",
    [switch]$Json
)

$ErrorActionPreference = "Continue"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..")).Path
$configPath = Join-Path $repoRoot ".agents\harness\config.json"

if (-not (Test-Path $configPath)) {
    Write-Error "No se encontró configuración del harness en $configPath"
    exit 1
}

$config = Get-Content -Path $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
$protectedBranches = @($config.project.protectedBranches)
$integrationBranch = $config.project.integrationBranch

Push-Location $repoRoot
try {
    $currentBranch = (git rev-parse --abbrev-ref HEAD 2>$null).Trim()
    $branchOk = $protectedBranches -notcontains $currentBranch

    $results = @()
    $allPassed = $branchOk

    $results += [PSCustomObject]@{
        check    = "branch-guard"
        command  = "git rev-parse --abbrev-ref HEAD (actual: $currentBranch)"
        passed   = $branchOk
        duration = "0.0s"
        detail   = if ($branchOk) { "Rama segura (integración objetivo: $integrationBranch)" } else { "PROHIBIDO operar en rama protegida '$currentBranch'" }
    }

    $commands = @($config.gates.$Gate)
    foreach ($item in $commands) {
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $output = Invoke-Expression $item.cmd 2>&1 | Out-String
        $exitCode = $LASTEXITCODE
        $sw.Stop()

        $passed = ($exitCode -eq 0)
        if ($item.required -and -not $passed) {
            $allPassed = $false
        }

        $trimmed = $output.Trim()
        if ($trimmed.Length -gt 400) {
            $trimmed = $trimmed.Substring($trimmed.Length - 400)
        }

        $results += [PSCustomObject]@{
            check    = $item.name
            command  = $item.cmd
            passed   = $passed
            duration = ("{0:N1}s" -f $sw.Elapsed.TotalSeconds)
            detail   = if ($passed) { "OK" } else { $trimmed }
        }
    }

    if ($Json) {
        [PSCustomObject]@{
            gate              = $Gate
            branch            = $currentBranch
            integrationBranch = $integrationBranch
            allPassed         = $allPassed
            checks            = $results
        } | ConvertTo-Json -Depth 5
    }
    else {
        Write-Host ""
        Write-Host "=== Harness QA Gate ($Gate) | Rama: $currentBranch ===" -ForegroundColor Cyan
        foreach ($r in $results) {
            $tag = if ($r.passed) { "[PASS]" } else { "[FAIL]" }
            $color = if ($r.passed) { "Green" } else { "Red" }
            Write-Host ("{0} {1,-18} ({2}) - {3}" -f $tag, $r.check, $r.duration, $r.command) -ForegroundColor $color
            if (-not $r.passed -and $r.detail) {
                Write-Host "       $($r.detail)" -ForegroundColor DarkRed
            }
        }
        Write-Host ""
        if ($allPassed) {
            Write-Host "Resultado Gate: APROBADO (listo para integrar en $integrationBranch / PR a $($config.project.releaseBranch))." -ForegroundColor Green
        }
        else {
            Write-Host "Resultado Gate: RECHAZADO. Corrige las fallas antes de continuar." -ForegroundColor Red
        }
    }

    if ($allPassed) { exit 0 } else { exit 1 }
}
finally {
    Pop-Location
}
