param(
    [string]$PythonPath = "$PSScriptRoot\.venv-ml\Scripts\python.exe"
)

$ErrorActionPreference = "Stop"

# Keep package downloads, model cache and temporary files on the project drive.
$trainingRoot = Split-Path -Parent $PSScriptRoot
$pipCache = Join-Path $trainingRoot ".cache\pip"
$temporary = Join-Path $trainingRoot ".tmp"
$huggingFace = Join-Path $trainingRoot ".cache\huggingface"

New-Item -ItemType Directory -Force -Path $pipCache, $temporary, $huggingFace | Out-Null
$env:PIP_CACHE_DIR = $pipCache
$env:TEMP = $temporary
$env:TMP = $temporary
$env:HF_HOME = $huggingFace
$env:TRANSFORMERS_CACHE = Join-Path $huggingFace "transformers"

if (-not (Test-Path -LiteralPath $PythonPath)) {
    throw "Python environment not found at $PythonPath. Create .venv-ml in ai-service first."
}

& $PythonPath -m pip install -r (Join-Path $PSScriptRoot "requirements-ml.txt")
if ($LASTEXITCODE -ne 0) {
    throw "Training dependency installation failed. Check the network and run this script again."
}

Write-Host "Training environment is ready on drive D; model cache is also configured on drive D."
