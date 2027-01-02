$ErrorActionPreference = 'Stop'
$env:LOCALAPPDATA = Join-Path $env:RUNNER_TEMP "Test Profile $PID"
New-Item -ItemType Directory -Path $env:LOCALAPPDATA | Out-Null
function Get-Commands($file) {
    $html = Get-Content $file -Raw -Encoding UTF8
    foreach ($block in [regex]::Matches($html, '(?s)<pre data-copy="[^"]+"><code>(.*?)</code>')) {
        # Match the copy button's textContent while preserving literal, encoded characters.
        $command = $block.Groups[1].Value -creplace '</?span>', ''
        $decoded = [Net.WebUtility]::HtmlDecode($command)
        if ($decoded.StartsWith('& {')) { $decoded } else { $decoded -split '\r?\n' }
    }
}
$commands = @(Get-Commands 'docs/windows/index.html')
$translated = @(Get-Commands 'docs/zh/windows/index.html')
if ($commands.Count -ne 9 -or ($commands -join "\n") -cne ($translated -join "\n")) {
    throw 'Expected nine matching commands across both languages'
}
# Exercise the regular and mirror recovery paths in separate shells.
$node, $tryVersion, $retryVersion, $install, $retryInstall, $archive, $setPath, $version, $catalog = $commands
foreach ($retry in @($retryVersion, $retryInstall)) {
    if ($retry -notlike '*--registry=https://registry.npmjs.org*') { throw 'Missing registry override' }
}
if ($PSVersionTable.PSEdition -eq 'Core') {
    $tryVersion = $retryVersion
    $install = $retryInstall
}
# Exercise the public package before the per-user installation adds sandbase to PATH.
foreach ($readme in Get-ChildItem -File -Filter 'README*.md') {
    $client = if ($readme.Name -in 'README.md', 'README.zh-CN.md') { 'codex' } else { 'minimax-code' }
    $lines = Get-Content $readme.FullName -Encoding UTF8
    if ($lines -cnotcontains "npx.cmd -y @sandbaseai/cli@latest catalog --client $client") {
        throw "Missing Windows $client preview in $readme"
    }
}
foreach ($client in 'codex', 'minimax-code') {
    $preview = @(npx.cmd -y @sandbaseai/cli@latest catalog --client $client)
    if ($LASTEXITCODE -ne 0) { throw "Could not preview $client with npx.cmd" }
    foreach ($action in @('connect', 'doctor')) {
        if ($preview -cnotcontains "  npx.cmd -y @sandbaseai/cli@latest $action --client $client") {
            throw "Missing Windows npx.cmd $action command in the published catalog"
        }
        # Use fixed arguments and help mode. Never authorize or edit a client in CI.
        $usage = @(npx.cmd -y @sandbaseai/cli@latest $action --client $client --help)
        if ($LASTEXITCODE -ne 0 -or $usage[0] -notlike "Usage: sandbase $action *") {
            throw "Cannot open npx.cmd $action help"
        }
    }
}
foreach ($line in @($node, $tryVersion, $install, $setPath, $version, $catalog)) {
    $result = & ([scriptblock]::Create($line))
    if ($LASTEXITCODE -ne 0) { throw "Command failed: $line" }
    if ($line -eq 'sandbase.cmd catalog --json') {
        if (-not ($result | Out-String | ConvertFrom-Json)) { throw 'Missing catalog' }
    }
}
$expected = Join-Path $env:LOCALAPPDATA 'SandBase\cli\sandbase.cmd'
if ((Get-Command sandbase.cmd).Source -ne $expected) { throw 'Unexpected CLI path' }

foreach ($action in @('connect', 'doctor')) {
    $usage = @(sandbase.cmd $action --client codex --help)
    if ($LASTEXITCODE -ne 0 -or $usage[0] -notlike "Usage: sandbase $action *") {
        throw "Cannot open installed sandbase.cmd $action help"
    }
}

# Keep this block identical to the copy button output (checked in catalog.test.ts).
$installAndCheck = {
npm.cmd install -g @sandbaseai/cli@latest; if ($?) {
sandbase.cmd --version }
}
$originalPath = $env:Path
$originalPrefix = $env:npm_config_prefix
$prefix = Join-Path $env:LOCALAPPDATA 'Global CLI'
New-Item -ItemType Directory -Path $prefix | Out-Null
try {
    $env:Path = "$prefix;$originalPath"
    $env:npm_config_prefix = $prefix
    # A native launcher failure must not fall through to the CLI already on PATH.
    $stub = Join-Path $prefix 'npm.cmd'
    Set-Content -LiteralPath $stub -Encoding ASCII -Value '@exit /b 17'
    if ((Get-Command npm.cmd).Source -ne $stub) { throw 'Missing npm failure fixture' }
    $failed = @(& $installAndCheck)
    if ($LASTEXITCODE -ne 17 -or $failed.Count) { throw 'Failed install reported a stale version' }
    Remove-Item -LiteralPath $stub

    $installed = @(& $installAndCheck)
    if ($LASTEXITCODE -ne 0 -or $installed[-1] -notmatch '^\d+\.\d+\.\d+$') { throw 'Missing installed version' }
    if ((Get-Command sandbase.cmd).Source -ne (Join-Path $prefix 'sandbase.cmd')) { throw 'Wrong CLI after install' }
} finally {
    $env:Path = $originalPath
    $env:npm_config_prefix = $originalPrefix
}

# Exercise the copied block with a local fixture, never installing the fixture.
Push-Location $env:LOCALAPPDATA
try {
    function npm.cmd { "install called" }
    $file = 'sandbaseai-cli-1.2.3.tgz'
    Set-Content -LiteralPath $file -Value 'fixture'
    $digest = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    Set-Content SHA256SUMS "$digest  $file"
    $verify = [scriptblock]::Create($archive)
    if ((& $verify) -ne 'install called') { throw 'Expected verified installation' }
    Add-Content -LiteralPath $file -Value 'changed'
    try { & $verify; throw 'Accepted modified archive' }
    catch { if ($_.Exception.Message -ne 'SHA-256 mismatch') { throw } }
    Set-Content SHA256SUMS "$digest  ../$file"
    try { & $verify; throw 'Accepted unexpected path' }
    catch { if ($_.Exception.Message -ne 'Unexpected SHA256SUMS format') { throw } }
} finally { Pop-Location }
