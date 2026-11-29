import test from 'node:test';
import assert from 'node:assert/strict';
import {
  htmlToStructuredLines,
  parseExamText,
  parseStructuredLinesToExam,
} from './wordExamParser.ts';

test('parseExamText extracts metadata, single choice, multi choice, true/false, and essay', () => {
  const sample = `
TRƯỜNG ĐẠI HỌC NGHỆ AN
Đề thi: Kiểm tra An toàn Web
Mô tả: Đề thi mẫu chuẩn học phần
Thời gian: 45 phút
Điểm đạt: 6,5

Câu 1 (2 điểm): Giao thức nào mã hóa truyền tải HTTP?
A. FTP
*B. HTTPS
C. Telnet
D. SMTP
Giải thích: HTTPS sử dụng TLS/SSL để mã hóa.

Câu 2 (2,5 điểm) [Nhiều đáp án]: Những phương thức HTTP nào an toàn theo chuẩn REST?
A. GET   B. POST   C. HEAD   D. DELETE
Đáp án: A, C

Câu 3 (1.5 điểm): Thuộc tính HttpOnly ngăn JavaScript đọc cookie.
A. Đúng
B. Sai
Đáp án: A

Câu 4 (4 điểm): Phân tích nguy cơ XSS và cách phòng chống.
`;

  const parsed = parseExamText(sample, 'fallback.docx');
  assert.equal(parsed.title, 'Kiểm tra An toàn Web');
  assert.equal(parsed.description, 'Đề thi mẫu chuẩn học phần');
  assert.equal(parsed.durationMinutes, 45);
  assert.equal(parsed.passScore, 6.5);
  assert.equal(parsed.examType, 'MIXED');
  assert.equal(parsed.questions.length, 4);
  assert.equal(parsed.warnings.length, 0);

  assert.equal(parsed.questions[0].type, 'SINGLE_CHOICE');
  assert.equal(parsed.questions[0].correctAnswer, 'b');
  assert.equal(parsed.questions[0].points, 2);
  assert.equal(parsed.questions[0].explanation, 'HTTPS sử dụng TLS/SSL để mã hóa.');

  assert.equal(parsed.questions[1].type, 'MULTI_CHOICE');
  assert.deepEqual(parsed.questions[1].correctAnswer, ['a', 'c']);
  assert.equal(parsed.questions[1].points, 2.5);
  assert.equal(parsed.questions[1].options.length, 4);

  assert.equal(parsed.questions[2].type, 'TRUE_FALSE');
  assert.equal(parsed.questions[2].correctAnswer, 'true');

  assert.equal(parsed.questions[3].type, 'ESSAY');
  assert.equal(parsed.questions[3].points, 4);
});

test('htmlToStructuredLines detects bold/underlined correct answers from Word HTML', () => {
  const html = `
    <p><strong>Đề kiểm tra Cơ sở dữ liệu</strong></p>
    <p>Câu 1: Lệnh SQL nào dùng để lọc dữ liệu?</p>
    <p>A. ORDER BY</p>
    <p><strong><u>B. WHERE</u></strong></p>
    <p>C. GROUP BY</p>
    <p>D. INSERT</p>
  `;

  const lines = htmlToStructuredLines(html);
  const parsed = parseStructuredLinesToExam(lines, { fallbackTitle: 'csdl.docx' });
  assert.equal(parsed.questions.length, 1);
  assert.equal(parsed.questions[0].correctAnswer, 'b');
  assert.equal(parsed.warnings.length, 0);
});

test('parseExamText resolves answers from trailing BẢNG ĐÁP ÁN table', () => {
  const sample = `
Câu 1: Thủ đô Việt Nam là gì?
A. Đà Nẵng
B. Hà Nội
C. Cần Thơ
D. Hải Phòng

Câu 2: Ngôn ngữ TypeScript biên dịch sang JavaScript.
A. Đúng
B. Sai

BẢNG ĐÁP ÁN
1. B   2. Sai
`;

  const parsed = parseExamText(sample, 'de_thi_on_tap.docx');
  assert.equal(parsed.title, 'de thi on tap');
  assert.equal(parsed.examType, 'MCQ');
  assert.equal(parsed.questions[0].correctAnswer, 'b');
  assert.equal(parsed.questions[1].type, 'TRUE_FALSE');
  assert.equal(parsed.questions[1].correctAnswer, 'false');
});

test('generateSampleExamDocxBuffer roundtrips cleanly through mammoth extractExamFromUploadedFile', async () => {
  const { extractExamFromUploadedFile, generateSampleExamDocxBuffer } = await import(
    '../server/wordImport.ts'
  );
  const buffer = await generateSampleExamDocxBuffer();
  assert.ok(buffer.length > 500);

  const parsed = await extractExamFromUploadedFile('de_thi_mau.docx', buffer);
  assert.equal(parsed.title, 'Đề mẫu Nhập nhanh từ Microsoft Word');
  assert.equal(parsed.examType, 'MIXED');
  assert.equal(parsed.durationMinutes, 30);
  assert.equal(parsed.passScore, 5);
  assert.equal(parsed.questions.length, 4);
  assert.equal(parsed.questions[0].type, 'SINGLE_CHOICE');
  assert.equal(parsed.questions[0].correctAnswer, 'b');
  assert.equal(parsed.questions[1].type, 'MULTI_CHOICE');
  assert.deepEqual(parsed.questions[1].correctAnswer, ['a', 'b']);
  assert.equal(parsed.questions[2].type, 'TRUE_FALSE');
  assert.equal(parsed.questions[2].correctAnswer, 'true');
  assert.equal(parsed.questions[3].type, 'ESSAY');
  assert.equal(parsed.questions[3].points, 4);
});

