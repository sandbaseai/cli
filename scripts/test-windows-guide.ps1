$ErrorActionPreference = 'Stop'
function Read-Host($Prompt, [switch]$AsSecureString) {
    if (!$AsSecureString) { throw 'Unmasked input' }
    ConvertTo-SecureString ' fixture-only ' -AsPlainText -Force
}
function Invoke-RestMethod($Method, $Uri, $Headers, $TimeoutSec, $MaximumRedirection, $ErrorAction) {
    $script:calls++
    if ($Method -ne 'Get' -or $Uri -ne 'https://api.sandbase.ai/v1/models' -or
        $Headers.Authorization -cne 'Bearer fixture-only' -or $MaximumRedirection -ne 0) {
        throw 'Unexpected request'
    }
    if ($script:failure) {
        $errorResponse = New-Object System.Exception
        Add-Member -InputObject $errorResponse -NotePropertyName Response -NotePropertyValue @{StatusCode=401}
        throw $errorResponse
    }
    'response body'
}
$previous = $env:SANDBASE_API_KEY
try {
    foreach ($page in 'docs/api-key/index.html','docs/zh/api-key/index.html') {
        $html = Get-Content -Raw -Encoding UTF8 $page
        $section = ($html -split '<h2 id="powershell">')[1] -split '<h2 ' | Select-Object -First 1
        $blocks = [regex]::Matches($section, '(?s)<pre [^>]*><code>(.*?)</code></pre>')
        if ($blocks.Count -ne 2) { throw $page }
        $setup, $check = $blocks | ForEach-Object {
            [scriptblock]::Create([Net.WebUtility]::HtmlDecode($_.Groups[1].Value))
        }
        $script:calls = 0
        $script:failure = $false
        $env:SANDBASE_API_KEY = $null
        if ((& $check) -ne 'Set SANDBASE_API_KEY first' -or $script:calls) { throw 'Missing key' }
        foreach ($invalid in @('Bearer fixture-only', 'fixture only', "fixture-only`n")) {
            $env:SANDBASE_API_KEY = $invalid
            if ((& $check) -notlike 'Invalid key format.*' -or $script:calls) { throw 'Malformed key accepted' }
        }
        if ((& $setup) -or $env:SANDBASE_API_KEY -cne 'fixture-only') { throw 'Prompt failed' }
        if ((& $check) -ne 'Model list accessible' -or $script:calls -ne 1) { throw 'Read failed' }
        $script:failure = $true
        if ((& $check) -ne 'HTTP 401' -or $script:calls -ne 2) { throw 'Status lost' }
        Remove-Item Env:SANDBASE_API_KEY
    }
} finally {
    $env:SANDBASE_API_KEY = $previous
}
