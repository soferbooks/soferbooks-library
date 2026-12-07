# Signs the website's APKs (the GitHub release soferbooks.com links to) with the Play upload key, not the
# public debug key (security review, 2026-12-06: anyone has the debug key, so anyone could make an "update"
# that installs over ours). Owner, 2026-12-06: "Sure" - the website APKs move to a private key.
#
# Before running: build the two APKs (cd android;
#   .\gradlew.bat assembleRelease -PsplitAbis=arm64-v8a,armeabi-v7a -PreactNativeArchitectures=arm64-v8a,armeabi-v7a)
# Writes release-apk\sofer-library-beta.apk (64-bit) and release-apk\sofer-library-beta-32bit.apk, the names the
# website links to. Uses the password kept by save-key-password.ps1 (no typing), else asks for it.
#
# Phones that installed an APK signed with the debug key (every one from soferbooks.com before this) cannot
# install these over it: Android refuses a different key. They must uninstall first (their books, tabs and
# history go), once.
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:USERPROFILE 'Documents\SoferBooks Library signing key'
$ks = Join-Path $dir 'soferbooks-library-upload.keystore'
$kept = Join-Path $dir 'upload-password.dpapi'
if (-not (Test-Path $ks)) { throw "No upload key at $ks (make-upload-key-and-sign.ps1 makes it)" }
$jbr = 'C:\Program Files\Android\Android Studio\jbr'
$env:JAVA_HOME = $jbr
$tools = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Android\Sdk\build-tools') | Sort-Object { [version]($_.Name -replace '-.*', '') } | Select-Object -Last 1
$zipalign = Join-Path $tools.FullName 'zipalign.exe'
$apksigner = Join-Path $tools.FullName 'apksigner.bat'
$root = Join-Path $PSScriptRoot '..'
$built = Join-Path $root 'android\app\build\outputs\apk\release'
$outDir = Join-Path $root 'release-apk'
New-Item -ItemType Directory -Force $outDir | Out-Null
$apks = @(
  @{ abi = 'arm64-v8a';   out = 'sofer-library-beta.apk' },
  @{ abi = 'armeabi-v7a'; out = 'sofer-library-beta-32bit.apk' }
)

if (Test-Path $kept) {
  $secure = Get-Content $kept | ConvertTo-SecureString
} else {
  $secure = Read-Host -AsSecureString 'Type the upload key password (nothing shows as you type)'
}
$env:SOFERBOOKS_UPLOAD_PASS = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
try {
  foreach ($a in $apks) {
    $src = Join-Path $built "app-$($a.abi)-release-unsigned.apk"
    if (-not (Test-Path $src)) { throw "Not built: $src (see the build line at the top)" }
    $aligned = Join-Path $env:TEMP "aligned-$($a.abi).apk"
    $out = Join-Path $outDir $a.out
    & $zipalign -f 4 $src $aligned
    if ($LASTEXITCODE) { throw "zipalign failed for $($a.abi)" }
    & $apksigner sign --ks $ks --ks-key-alias upload --ks-pass env:SOFERBOOKS_UPLOAD_PASS --out $out $aligned
    if ($LASTEXITCODE) { throw "apksigner failed: $($a.out) is not signed" }
    Remove-Item $aligned -ErrorAction SilentlyContinue
    Write-Host ''
    Write-Host $a.out -ForegroundColor Cyan
    & $apksigner verify --print-certs $out | Select-String 'DN:|SHA-256'
  }
} finally { Remove-Item Env:\SOFERBOOKS_UPLOAD_PASS -ErrorAction SilentlyContinue }
Write-Host ''
Write-Host "Done: both APKs in $outDir, signed by Sofer Books LLC (not Android Debug)." -ForegroundColor Green
