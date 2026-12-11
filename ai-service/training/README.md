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
4. Trích xuất trường: BIO tags như `B-TITLE`, `B-AUTHOR`, `B-DOI`, `B-ISSN`, `B-JOURNAL`, `B-YEAR`.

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
  --train data/processed/evidence_ner/train.jsonl `
  --validation data/processed/evidence_ner/validation.jsonl `
  --test data/processed/evidence_ner/test.jsonl `
  --output models/evidence-xlmr-ner `
  --labels O,B-TITLE,I-TITLE,B-AUTHOR,I-AUTHOR,B-DOI,I-DOI,B-ISSN,I-ISSN,B-YEAR,I-YEAR,B-JOURNAL,I-JOURNAL `
  --max-length 256 --max-steps 120 --batch-size 8 --class-weighted
```

Để tạo bộ NER lớn hơn từ 400 bản ghi metadata OpenAlex đã lưu trong dự án,
chạy trước:

```powershell
python training/prepare_ner_dataset.py
```

Bộ này có nhãn BIO cho tiêu đề, tác giả, DOI, ISSN, tạp chí và năm; Abstract
được giữ trong dữ liệu để mô phỏng tài liệu bài báo thực tế. Khi đưa vào mô hình,
độ dài được giới hạn bằng `--max-length`; phần vượt quá giới hạn cần được xử lý
theo cửa sổ trượt khi đánh giá tài liệu dài. Lệnh trên dùng weighted loss để giảm
thiên lệch về nhãn O. Sau khi fine-tune tiếp từ checkpoint, mô hình duy nhất
`models/evidence-xlmr-ner` đạt Precision 97,44%, Recall 99,13% và F1 98,28%
trên 60 mẫu OpenAlex có Abstract. Đây là benchmark metadata-derived, chưa phải
kết quả đánh giá cuối cùng trên PDF/DOCX được con người gán nhãn.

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

Để kiểm tra khả năng tổng quát hóa trên tài liệu thật, chạy:

```powershell
python training/evaluate_real_ner.py
```

Lần kiểm tra hiện tại dùng 3 PDF bài báo thật trong thư mục dữ liệu người dùng,
với metadata được kiểm tra thủ công từ minh chứng dự án. Mô hình đạt Precision
21,74%, Recall 38,46% và F1 27,78% trên tập chẩn đoán nhỏ này. Khoảng cách lớn
so với benchmark OpenAlex cho thấy mô hình chưa thể coi là đã đạt 70% trên PDF
thực tế; cần bổ sung thêm PDF/DOCX được gán nhãn thủ công và huấn luyện theo
bố cục tài liệu thật.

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

Để mở rộng riêng dữ liệu tiếng Việt theo từng loại tài liệu, dùng script có
phân trang OpenAlex:

```powershell
$env:OPENALEX_API_KEY="key-cua-ban" # tùy chọn nhưng cần khi phân trang lớn
python training/fetch_vietnamese_document_type_corpus.py --per-label 300
```

OpenAlex chỉ cung cấp metadata/abstract; hệ thống không tự tải toàn văn có bản
quyền. Các biến thể sinh cho nhãn ít mẫu chỉ thay đổi bố cục dòng do PDF/DOCX
trích xuất, không tạo nội dung học thuật mới và không được đưa vào validation
hoặc test.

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

## Lựa chọn model theo ngôn ngữ

XLM-R trước tiên nhận diện ngôn ngữ. Khi kết quả là tiếng Việt, hệ thống dùng
PhoBERT để phân loại loại tài liệu. Khi kết quả là tiếng Anh, tiếng Nga hoặc
tiếng Trung, hệ thống dùng XLM-R. Không dùng XLM-R để phân loại loại tài liệu
tiếng Việt trong luồng chính.

Sau khi chạy script khởi tạo với `-Train`, model được tạo tại:

```text
models/document_type_phobert_vi_v2
models/document_type_xlmr_v3
```

Sau khi bổ sung metadata OpenAlex và các biến thể bố cục chỉ dùng cho tập train,
tập tiếng Việt dùng cho PhoBERT v2 có 635 mẫu thật thuộc 5 nhãn. Tập train được
bổ sung 74 biến thể bố cục an toàn cho các nhãn ít mẫu; validation/test vẫn giữ
nguyên dữ liệu thật. Trên cùng 96 mẫu test, PhoBERT v2 đạt Accuracy 77,08% và
F1 macro 78,15%, so với PhoBERT v1 đạt Accuracy 47,92% và F1 macro 27,04%.
Các con số này là kết quả của lần chạy thử 100 bước trên CPU; khi chạy đầy đủ
nhiều bước hơn cần đánh giá lại, không được coi 77,08% là mức cố định cho mọi
dữ liệu mới.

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
ANALYZER_VIETNAMESE_DOCUMENT_MODEL_PATH=models/document_type_phobert_vi_v2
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
