$ErrorActionPreference = 'Stop'
$env:LOCALAPPDATA = Join-Path $env:RUNNER_TEMP "Test Profile $PID"
New-Item -ItemType Directory -Path $env:LOCALAPPDATA | Out-Null
function Get-Commands($file) {
    $html = Get-Content $file -Raw -Encoding UTF8
    foreach ($block in [regex]::Matches($html, '(?s)<pre data-copy="[^"]+"><code>(.*?)</code>')) {
        [Net.WebUtility]::HtmlDecode($block.Groups[1].Value) -split '\r?\n'
    }
}
$commands = @(Get-Commands 'docs/windows/index.html')
$translated = @(Get-Commands 'docs/zh/windows/index.html')
if ($commands.Count -ne 6 -or ($commands -join "\n") -cne ($translated -join "\n")) {
    throw 'Expected six matching commands across both languages'
}
foreach ($line in $commands) {
    $result = & ([scriptblock]::Create($line))
    if ($LASTEXITCODE -ne 0) { throw "Command failed: $line" }
    if ($line -eq 'sandbase.cmd catalog --json') {
        if (-not ($result | Out-String | ConvertFrom-Json)) { throw 'Missing catalog' }
    }
}
$expected = Join-Path $env:LOCALAPPDATA 'SandBase\cli\sandbase.cmd'
if ((Get-Command sandbase.cmd).Source -ne $expected) { throw 'Unexpected CLI path' }
