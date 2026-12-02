# EvidenceXLMR training

## Chuẩn bị dữ liệu minh chứng

Tạo bộ dữ liệu cục bộ từ PDF và DOCX do người dùng cung cấp:

```powershell
python training/prepare_evidence_dataset.py `
  --input data\source `
  --output data\processed
```

Nếu chạy từ thư mục `ai-service`, có thể bỏ cả hai tham số vì đây là giá trị
mặc định. Dữ liệu gốc của dự án được lưu tại `data/source`; các file đã xử lý
được tạo tại `data/processed`.

Script chuẩn hóa văn bản, gán nhãn tài liệu, tạo metadata cho DOI/tác giả/năm/nguồn
và tạo thêm bộ BIO cho bài toán nhận dạng thực thể. Tài liệu scan không có lớp chữ
được đánh dấu `needs_ocr=true` để không biến dữ liệu rỗng thành nhãn giả.
Script cũng tạo ba tập độc lập theo seed cố định: 70% `train`, 15% `validation`
và 15% `test`. Các file đầu ra là `evidence_classification_{split}.jsonl` và
`evidence_ner_{split}.jsonl`; trường văn bản chuẩn là `document_text`, nhãn phân loại
là `label` và mã số dùng để huấn luyện là `reference_label_id`.

Đây là mô hình mới của bài toán, không phải tên thư viện: `EvidenceXLMR` = `FacebookAI/xlm-roberta-base` + đầu phân loại hoặc đầu gán nhãn token được fine-tune trên dữ liệu minh chứng của dự án.
Nhãn phân loại nghiên cứu được gắn với mã dòng trong `Bảng 1` của dự thảo mới:
`PUBLICATION_1_1` đến `PUBLICATION_1_5`, `PUBLICATION_2_1` đến
`PUBLICATION_2_5A/B`, các nhóm sách `PUBLICATION_3_1A/C` và
`PUBLICATION_3_2A/D`, giải thưởng `PUBLICATION_4_1/4_2` và chuyển giao
`PUBLICATION_5`. Mỗi mã ánh xạ trực tiếp sang luật quy đổi tương ứng; các nhánh
Q1–Q4 của mục 1.1 được quyết định sau khi ISSN được đối chiếu với danh mục xếp hạng.

## Ba nhiệm vụ trong API

1. Nhận diện ngôn ngữ: `Vietnamese`, `English`, `Russian`, `Chinese` bằng checkpoint `LanguageXLMR`.
2. Phân loại loại tài liệu: `JOURNAL_ARTICLE`, `CONFERENCE_PAPER`, `THESIS`, `TEXTBOOK`, `RESEARCH_REPORT`, `TEACHING_ASSIGNMENT`, `OTHER` bằng checkpoint `DocumentTypeXLMR`.
3. Đối chiếu mã quy đổi: model publication cũ + ISSN/Q/SCImago + luật nghiệp vụ để xác định `PUBLICATION_*`.
4. Trích xuất trường: BIO tags như `B-TITLE`, `I-TITLE`, `B-AUTHOR`, `B-DOI`, `B-YEAR`, `B-SOURCE`.

Ví dụ huấn luyện:

```powershell
# Chạy từ thư mục ai-service; script giữ cache và file tạm trên ổ D.
powershell -ExecutionPolicy Bypass -File .\setup_ml.ps1

# Hoặc nếu môi trường đã cài đủ thư viện:
pip install -r requirements-ml.txt
python training/train_xlmr.py `
  --train data/processed/evidence_classification_train.jsonl `
  --validation data/processed/evidence_classification_validation.jsonl `
  --test data/processed/evidence_classification_test.jsonl `
  --output models/evidence-xlmr-cls `
  --labels PUBLICATION_1_1,PUBLICATION_1_2,PUBLICATION_1_3,PUBLICATION_1_4,PUBLICATION_1_5,PUBLICATION_2_1,PUBLICATION_2_2,PUBLICATION_2_3,PUBLICATION_2_4,PUBLICATION_2_5A,PUBLICATION_2_5B,PUBLICATION_3_1A,PUBLICATION_3_1B,PUBLICATION_3_1C,PUBLICATION_3_2A,PUBLICATION_3_2B,PUBLICATION_3_2C,PUBLICATION_3_2D,PUBLICATION_4_1,PUBLICATION_4_2,PUBLICATION_5,TEACHING,OTHER `
  --label-field reference_label_id

python training/train_ner.py `
  --train data/processed/evidence_ner_train.jsonl `
  --validation data/processed/evidence_ner_validation.jsonl `
  --test data/processed/evidence_ner_test.jsonl `
  --output models/evidence-xlmr-ner `
  --labels O,B-TITLE,I-TITLE,B-AUTHOR,I-AUTHOR,B-DOI,I-DOI,B-YEAR,I-YEAR,B-SOURCE,I-SOURCE
```

Sau khi fine-tune, đặt `ANALYZER_MODEL_PATH=models/evidence-xlmr-cls`,
`ANALYZER_DOCUMENT_MODEL_PATH=models/document_type_xlmr_v3`,
`ANALYZER_LANGUAGE_MODEL_PATH=models/language_xlmr_v1` và
`ANALYZER_NER_MODEL_PATH=models/evidence-xlmr-ner` trong AI service. API
`/analyze` trả riêng ngôn ngữ và loại tài liệu, sau đó mới đối chiếu mã quy đổi.
Nếu checkpoint không có,
độ tin cậy thấp hoặc metadata còn thiếu, API mới gọi LLM tương thích OpenAI.
Nếu cả hai phương án trên không dùng được, hệ thống quay về heuristic minh bạch
và trả `model=heuristic-v1`.

Hai lệnh huấn luyện đều đánh giá trên tập `test` và ghi các chỉ số vào
`test_metrics.json`. Với phân loại, báo cáo Accuracy, Precision macro, Recall
macro và F1 macro. Với NER, báo cáo Precision, Recall và F1 ở mức thực thể.

## Chạy tạm bằng API LLM

Nếu chưa có checkpoint XLM-R, có thể bật bộ phân tích qua API OpenAI-compatible:

```env
ANALYZER_USE_LLM=true
OPENAI_API_KEY=your-key
OPENAI_CHAT_MODEL=gpt-4o-mini
```

Với Gemini hoặc Ollama, giữ nguyên code và đổi `OPENAI_BASE_URL`, `OPENAI_CHAT_MODEL` theo provider. Nếu API lỗi, `/analyze` tự quay về `heuristic-v1` để luồng kê khai không bị dừng.

## Bổ sung dữ liệu bài báo đa ngôn ngữ

Metadata bài báo công khai được lưu tại
`data/external/scholarly_metadata/openalex_multilingual.jsonl`. Bộ mẫu hiện
gồm 400 bản ghi, chia đều cho tiếng Việt, tiếng Anh, tiếng Nga và tiếng Trung;
151 bản ghi có ISSN khớp snapshot SCImago 2025 và được gắn Q1–Q4 cùng mã
`PUBLICATION_1_1`.
Mỗi bản ghi có tiêu đề, abstract, tác giả, DOI, ISSN, tạp chí, năm xuất bản và
trạng thái Open Access. Các bản ghi khớp SCImago có `quartile` và
`suggested_rule_code`; các bản ghi còn lại có `label_origin` là
`openalex_metadata_unverified`, vì mã dòng Bảng 1 chưa thể xác định chắc chỉ
từ metadata.

Có thể tải lại hoặc mở rộng bộ dữ liệu bằng:

```powershell
python training/fetch_scholarly_metadata.py --per-language 100
```

Script chỉ tải metadata và abstract từ OpenAlex, không tự tải PDF của nhà xuất
bản. Toàn văn chỉ được thêm khi là Open Access hoặc do chủ dự án cung cấp.

## Bộ dữ liệu phân loại loại tài liệu

Bộ dữ liệu đã gán nhãn và chia 70/15/15 nằm tại `data/processed/document_type`.
Bộ hiện có khoảng 2.622 mẫu sau khi gộp metadata OpenAlex với tài liệu phân công
giảng dạy thật của dự án. Checkpoint `models/document_type_xlmr_v3` đạt Accuracy
70,23% và F1 macro 72,60% trên 393 mẫu test.

## Bộ dữ liệu nhận diện ngôn ngữ

Chạy `python training/prepare_language_dataset.py` để tạo bộ cân bằng 4 ngôn
ngữ tại `data/processed/language_id`. Checkpoint `models/language_xlmr_v1`
được fine-tune trên 4.000 mẫu train và đạt Accuracy 100% trên tập test 1.000
bản ghi. Kết quả này vẫn cần tiếp tục kiểm tra trên văn bản thực tế của dự án.

## PhoBERT và XLM-R cho tài liệu tiếng Việt

XLM-R trước tiên nhận diện ngôn ngữ. Khi kết quả là tiếng Việt, hệ thống có thể
dùng PhoBERT để phân loại loại tài liệu; với các ngôn ngữ khác, hệ thống dùng
XLM-R. PhoBERT được fine-tune và so sánh với XLM-R trên cùng bộ tài liệu tiếng
Việt, cùng cách chia train/validation/test.

Sau khi chạy script khởi tạo với `-Train`, kết quả được lưu tại:

```text
models/document_type_phobert_vi_v1
models/vietnamese_document_model_comparison.json
```

File JSON cuối cùng chứa Accuracy, Precision macro, Recall macro và F1 macro
của hai mô hình trên cùng một tập test, nên có thể dùng trực tiếp trong báo cáo
để giải thích lựa chọn mô hình.

Sau khi bổ sung metadata OpenAlex, tập tiếng Việt có 536 mẫu, gồm 5 nhãn: bài
báo tạp chí, luận án, báo cáo nghiên cứu, phân công giảng dạy và loại khác.
Lần chạy kiểm tra nhanh 30 bước trên cùng 81 mẫu test cho thấy PhoBERT đạt
Accuracy 56,79%, F1 macro 29,33%; XLM-R đạt Accuracy 37,04%, F1 macro 10,81%.
Đây là kết quả ban đầu, chưa phải kết quả cuối cùng vì số bước huấn luyện còn
thấp và một số nhãn vẫn ít dữ liệu. File metrics chi tiết được lưu trong
`training/vietnamese_document_model_comparison.json`.

## Chạy mô hình lần đầu trên máy mới

Repository có kèm bộ dữ liệu nguồn trong `data/model-training-data.zip`.
Script sẽ tự giải nén vào `data/external`. Trọng số XLM-R
không đưa vào Git vì hai checkpoint có kích thước nhiều GB. Script bên dưới sẽ
tự tạo môi trường `.venv-ml` trên ổ đĩa dự án, cài thư viện, tải
`FacebookAI/xlm-roberta-base` và `vinai/phobert-base` từ Hugging Face vào
`.cache/huggingface`, chuẩn bị dữ liệu và huấn luyện lại các mô hình:

```powershell
cd D:\DOANTOTNGHIEP\ai-service
.\setup_ai_models.ps1 -Train
```

Lần đầu có thể mất nhiều thời gian vì phải tải mô hình nền và huấn luyện. Nếu
chỉ muốn chuẩn bị dữ liệu trước, chạy:

```powershell
.\setup_ai_models.ps1
```

Sau khi huấn luyện xong, bảo đảm `ai-service/.env` có:

```dotenv
ANALYZER_DOCUMENT_MODEL_PATH=models/document_type_xlmr_v3
ANALYZER_VIETNAMESE_DOCUMENT_MODEL_PATH=models/document_type_phobert_vi_v1
ANALYZER_LANGUAGE_MODEL_PATH=models/language_xlmr_v1
```

Khởi động API:

```powershell
.\.venv-ml\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8000
```

Muốn chạy nhanh để kiểm tra pipeline trên máy yếu, có thể giới hạn số bước:

```powershell
.\setup_ai_models.ps1 -Train -DocumentMaxSteps 50 -LanguageMaxSteps 50 -PhoBertMaxSteps 50
```

Các checkpoint sinh ra trong thư mục `models/` chỉ nằm cục bộ; không commit
chúng lên GitHub vì vượt giới hạn kích thước phù hợp của repository.
