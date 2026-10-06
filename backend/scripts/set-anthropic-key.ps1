$ErrorActionPreference = "Stop"

$envPath = Join-Path $PSScriptRoot "..\.env"
if (-not (Test-Path -LiteralPath $envPath -PathType Leaf)) {
    throw "backend/.env does not exist. Copy .env.example to .env first, then run this script again."
}

$secureKey = Read-Host "Paste your Anthropic API key (input is hidden)" -AsSecureString
$keyPointer = [IntPtr]::Zero
$apiKey = $null

try {
    $keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
    $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
    if ($apiKey -notmatch "^sk-ant-[A-Za-z0-9_-]+$") {
        throw "That key does not look like an Anthropic API key. Nothing was written."
    }

    $lines = [System.Collections.Generic.List[string]]::new()
    foreach ($line in [System.IO.File]::ReadAllLines($envPath)) {
        $lines.Add($line)
    }
    $keyLines = @($lines | Where-Object { $_ -match "^ANTHROPIC_API_KEY=" })
    if ($keyLines.Count -gt 1) {
        throw "backend/.env contains multiple ANTHROPIC_API_KEY entries. Remove the duplicates and try again."
    }

    $setting = "ANTHROPIC_API_KEY=$apiKey"
    if ($keyLines.Count -eq 1) {
        for ($index = 0; $index -lt $lines.Count; $index++) {
            if ($lines[$index] -match "^ANTHROPIC_API_KEY=") {
                $lines[$index] = $setting
                break
            }
        }
    } else {
        $lines.Add($setting)
    }

    [System.IO.File]::WriteAllLines(
        $envPath,
        $lines.ToArray(),
        [System.Text.UTF8Encoding]::new($false)
    )
    Write-Host "Anthropic API key saved to backend/.env. The key was not displayed."
    Write-Host "Restart the backend worker to load the new setting."
} finally {
    if ($keyPointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer)
    }
    if ($secureKey) {
        $secureKey.Dispose()
    }
    $apiKey = $null
}
