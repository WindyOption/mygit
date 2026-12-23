@echo off
setlocal DisableDelayedExpansion
set "BACKUP_SCRIPT=%~f0"
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference = 'Stop'; $code = [IO.File]::ReadAllText($env:BACKUP_SCRIPT) -split '(?m)^# PowerShell start', 2; & ([scriptblock]::Create($code[1]))"
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%

# PowerShell start
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = [IO.FileInfo]::new($env:BACKUP_SCRIPT).Directory
$skipDirs = 'node_modules', 'dist', 'dist-lan', 'target', '__pycache__'
$skipFiles = '.DS_Store', 'Thumbs.db', 'desktop.ini'
$name = 'mygit-backup-{0:yyyyMMdd-HHmmss}-{1}.zip' -f (Get-Date), $PID
$output = Join-Path $root.FullName $name
$temp = "$output.part"

function Add-Directory($dir, $prefix) {
    foreach ($item in $dir.EnumerateFileSystemInfos()) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        $path = $prefix + $item.Name
        if ($item -is [IO.DirectoryInfo]) {
            if ($path -eq 'noodles/data/image') { continue }
            if ($item.Name.StartsWith('.') -or $item.Name -in $skipDirs) { continue }
            [void]$zip.CreateEntry("$path/")
            Add-Directory $item "$path/"
        } else {
            if ($item.Name -in $skipFiles) { continue }
            if ($path -match '^mygit-backup-\d{8}-\d{6}-\d+\.zip(\.part)?$') { continue }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $item.FullName, $path)
        }
    }
}

Write-Host "Backing up $($root.FullName) ..."
$zip = [IO.Compression.ZipFile]::Open($temp, 'Create')
try {
    try { Add-Directory $root '' } finally { $zip.Dispose() }
    [IO.File]::Move($temp, $output)
} finally {
    if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
}
Write-Host "Backup saved to $output"
