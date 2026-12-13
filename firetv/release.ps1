# Publishes the Fire TV app so every TV can update itself from Settings -> App & updates.
#
#   1. Bump versionName in firetv\version.properties (and "version" in package.json) to the new
#      quiz version, e.g. 1.3.0 -> 1.3.1. Commit, tag v1.3.1 and push as usual.
#   2. .\firetv\release.ps1 -Notes "What changed"
#
# Builds the app and attaches the .apk to the GitHub release v<version> on the repository named in
# version.properties (updateRepo), creating that release if needed. The repository must be public for
# TVs to see it. Uses $env:GITHUB_TOKEN, the GitHub CLI (gh) if installed, or the GitHub login git uses.
param([string]$Notes = '')

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

& (Join-Path $Root 'build.ps1')
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw 'Build failed' }

$props = @{}
Get-Content (Join-Path $Root 'version.properties') | Where-Object { $_ -match '^\s*([^#=\s]+)\s*=\s*(.*)$' } | ForEach-Object { $props[$Matches[1]] = $Matches[2].Trim() }
$Version = $props['versionName']
$Repo = $props['updateRepo']
$Apk = Join-Path $Root "dist\ChristmasQuiz-FireTV-$Version.apk"
$Tag = "v$Version"

$Token = $env:GITHUB_TOKEN
if (-not $Token -and (Get-Command gh -ErrorAction SilentlyContinue)) { $Token = (& gh auth token 2>$null) }
if (-not $Token) {
    # Ask git for the GitHub login it already uses. Windows PowerShell would add a byte-order mark if this
    # text were piped, which git rejects, so it is written to a temporary file without one.
    $req = [IO.Path]::GetTempFileName()
    [IO.File]::WriteAllText($req, "protocol=https`nhost=github.com`n`n", (New-Object Text.UTF8Encoding $false))
    $psi = New-Object Diagnostics.ProcessStartInfo 'cmd.exe', "/c git credential fill < `"$req`""
    $psi.RedirectStandardOutput = $true; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
    $proc = [Diagnostics.Process]::Start($psi); $out = $proc.StandardOutput.ReadToEnd(); $proc.WaitForExit()
    Remove-Item $req -ErrorAction SilentlyContinue
    $line = ($out -split "`r?`n") | Where-Object { $_ -like 'password=*' } | Select-Object -First 1
    if ($line) { $Token = $line.Substring(9) }
}
if (-not $Token) { throw 'No GitHub login found. Set $env:GITHUB_TOKEN or install the GitHub CLI and run "gh auth login".' }

$headers = @{ Authorization = "Bearer $Token"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'ChristmasQuiz-release' }
$api = "https://api.github.com/repos/$Repo"

# The tag should already be pushed, so the release points at the right code.
try { Invoke-RestMethod -Headers $headers "$api/git/ref/tags/$Tag" | Out-Null }
catch { throw "Tag $Tag isn't on GitHub yet. Commit, then: git tag $Tag; git push; git push origin $Tag" }

$release = $null
try { $release = Invoke-RestMethod -Headers $headers "$api/releases/tags/$Tag" }
catch { if ($_.Exception.Response.StatusCode.value__ -ne 404) { throw } }

if (-not $release) {
    $body = @{ tag_name = $Tag; name = $Tag; body = $(if ($Notes) { $Notes } else { "Version $Version" }); draft = $false; prerelease = $false } | ConvertTo-Json
    $release = Invoke-RestMethod -Method Post -Headers $headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body)) "$api/releases"
    Write-Host "Created release $Tag"
}

$name = [IO.Path]::GetFileName($Apk)
foreach ($a in $release.assets) {
    if ($a.name -eq $name) { Invoke-RestMethod -Method Delete -Headers $headers "$api/releases/assets/$($a.id)" | Out-Null; Write-Host "Replaced the existing $name" }
}
$uploadUrl = $release.upload_url -replace '\{.*\}$', ''
Invoke-RestMethod -Method Post -Headers $headers -ContentType 'application/vnd.android.package-archive' -InFile $Apk "${uploadUrl}?name=$name" | Out-Null
Write-Host "Published the Fire TV app to https://github.com/$Repo/releases/tag/$Tag"
Write-Host "Direct download: https://github.com/$Repo/releases/download/$Tag/$name"
