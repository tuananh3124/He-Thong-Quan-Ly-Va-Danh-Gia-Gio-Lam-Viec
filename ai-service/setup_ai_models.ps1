param(
    [switch]$Train,
    [switch]$SkipInstall,
    [int]$DocumentMaxSteps = 300,
    [int]$LanguageMaxSteps = 150,
    [int]$PhoBertMaxSteps = 300
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$trainingData = Join-Path $PSScriptRoot "data\external"
$trainingArchive = Join-Path $PSScriptRoot "data\model-training-data.zip"
if (-not (Test-Path -LiteralPath $trainingData)) {
    if (-not (Test-Path -LiteralPath $trainingArchive)) {
        throw "Không tìm thấy data/external hoặc data/model-training-data.zip. Hãy tải đủ dữ liệu từ repository."
    }
    Write-Host "Giải nén bộ dữ liệu huấn luyện..."
    New-Item -ItemType Directory -Force -Path $trainingData | Out-Null
    Expand-Archive -LiteralPath $trainingArchive -DestinationPath $trainingData -Force
}

$python = Join-Path $PSScriptRoot ".venv-ml\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) {
    if ($SkipInstall) {
        throw "Không tìm thấy .venv-ml. Hãy bỏ -SkipInstall ở lần chạy đầu."
    }
    Write-Host "Tạo môi trường Python trên ổ D..."
    py -3.12 -m venv .venv-ml
}

$env:HF_HOME = Join-Path $PSScriptRoot ".cache\huggingface"
$env:TRANSFORMERS_CACHE = Join-Path $env:HF_HOME "transformers"
New-Item -ItemType Directory -Force -Path $env:HF_HOME, $env:TRANSFORMERS_CACHE | Out-Null

if (-not $SkipInstall) {
    Write-Host "Cài thư viện huấn luyện..."
    & $python -m pip install --upgrade pip
    & $python -m pip install -r requirements.txt -r requirements-ml.txt
}

Write-Host "Chuẩn bị dữ liệu phân loại loại tài liệu..."
& $python training/prepare_document_type_dataset.py `
    --input data/external/document_types/document_type_corpus_merged.jsonl `
    --output-dir data/processed/document_type `
    --min-confidence 0.9

Write-Host "Chuẩn bị dữ liệu phân loại ngôn ngữ..."
& $python training/prepare_language_dataset.py `
    --input data/external/language_id `
    --output-dir data/processed/language_id

Write-Host "Chuẩn bị dữ liệu tài liệu tiếng Việt cho PhoBERT/XLM-R..."
& $python training/prepare_vietnamese_document_dataset.py `
    --input data/external/document_types/document_type_corpus_merged_v2.jsonl `
    --output-dir data/processed/document_type_vi_v2 `
    --labels JOURNAL_ARTICLE,THESIS,RESEARCH_REPORT,TEACHING_ASSIGNMENT,OTHER

Write-Host "Bổ sung biến thể bố cục cho các nhãn ít mẫu..."
& $python training/augment_vietnamese_train.py `
    --input data/processed/document_type_vi_v2/train.jsonl `
    --output data/processed/document_type_vi_v2/train_balanced.jsonl `
    --target-per-label 80

if (-not $Train) {
    Write-Host "Đã chuẩn bị dữ liệu. Chạy lại với -Train để fine-tune hai mô hình."
    exit 0
}

Write-Host "Fine-tune mô hình phân loại loại tài liệu..."
& $python training/train_xlmr.py `
    --train data/processed/document_type/train.jsonl `
    --validation data/processed/document_type/validation.jsonl `
    --test data/processed/document_type/test.jsonl `
    --output models/document_type_xlmr_v3 `
    --labels JOURNAL_ARTICLE,CONFERENCE_PAPER,THESIS,TEXTBOOK,RESEARCH_REPORT,TEACHING_ASSIGNMENT,OTHER `
    --text-field text `
    --label-field label `
    --max-length 256 `
    --batch-size 4 `
    --max-steps $DocumentMaxSteps `
    --class-weighted

Write-Host "Fine-tune mô hình phân loại ngôn ngữ..."
& $python training/train_xlmr.py `
    --train data/processed/language_id/train.jsonl `
    --validation data/processed/language_id/validation.jsonl `
    --test data/processed/language_id/test.jsonl `
    --output models/language_xlmr_v1 `
    --labels Vietnamese,English,Russian,Chinese `
    --text-field text `
    --label-field label `
    --max-length 128 `
    --batch-size 8 `
    --max-steps $LanguageMaxSteps

Write-Host "Fine-tune PhoBERT trên tài liệu tiếng Việt..."
& $python training/train_phobert.py `
    --train data/processed/document_type_vi_v2/train_balanced.jsonl `
    --validation data/processed/document_type_vi_v2/validation.jsonl `
    --test data/processed/document_type_vi_v2/test.jsonl `
    --output models/document_type_phobert_vi_v2 `
    --labels JOURNAL_ARTICLE,THESIS,RESEARCH_REPORT,TEACHING_ASSIGNMENT,OTHER `
    --text-field text `
    --label-field label `
    --max-length 256 `
    --batch-size 4 `
    --max-steps $PhoBertMaxSteps `
    --class-weighted `
    --oversample

Write-Host "Hoàn tất. Tiếng Việt dùng PhoBERT; tiếng Anh/Nga/Trung dùng XLM-R."
