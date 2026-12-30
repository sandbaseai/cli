$ErrorActionPreference = 'Stop'
$env:LOCALAPPDATA = Join-Path $env:RUNNER_TEMP "Test Profile $PID"
New-Item -ItemType Directory -Path $env:LOCALAPPDATA | Out-Null
function Get-Commands($file) {
    $html = Get-Content $file -Raw -Encoding UTF8
    foreach ($block in [regex]::Matches($html, '(?s)<pre data-copy="[^"]+"><code>(.*?)</code>')) {
        # Match the copy button's textContent while preserving literal, encoded characters.
        $command = $block.Groups[1].Value -creplace '</?span>', ''
        [Net.WebUtility]::HtmlDecode($command) -split '\r?\n'
    }
}
$commands = @(Get-Commands 'docs/windows/index.html')
$translated = @(Get-Commands 'docs/zh/windows/index.html')
if ($commands.Count -ne 8 -or ($commands -join "\n") -cne ($translated -join "\n")) {
    throw 'Expected eight matching commands across both languages'
}
# Exercise the regular and mirror recovery paths in separate shells.
$node, $tryVersion, $retryVersion, $install, $retryInstall, $setPath, $version, $catalog = $commands
foreach ($retry in @($retryVersion, $retryInstall)) {
    if ($retry -notlike '*--registry=https://registry.npmjs.org*') { throw 'Missing registry override' }
}
if ($PSVersionTable.PSEdition -eq 'Core') {
    $tryVersion = $retryVersion
    $install = $retryInstall
}
# Exercise the public package before the per-user installation adds sandbase to PATH.
$preview = @(npx.cmd -y @sandbaseai/cli@latest catalog --client codex)
if ($LASTEXITCODE -ne 0) { throw 'Could not preview Codex with npx.cmd' }
foreach ($action in @('connect', 'doctor')) {
    if ($preview -cnotcontains "  npx.cmd -y @sandbaseai/cli@latest $action --client codex") {
        throw "Missing Windows npx.cmd $action command in the published catalog"
    }
    # Use fixed arguments and help mode. Never authorize or edit a client in CI.
    $usage = @(npx.cmd -y @sandbaseai/cli@latest $action --client codex --help)
    if ($LASTEXITCODE -ne 0 -or $usage[0] -notlike "Usage: sandbase $action *") {
        throw "Cannot open npx.cmd $action help"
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
