import mammoth from 'mammoth';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import {
  htmlToStructuredLines,
  parseExamText,
  parseStructuredLinesToExam,
  type ParsedExamFromWord,
} from '../lib/wordExamParser.ts';

function isZipDocx(buffer: Buffer): boolean {
  return buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b; // PK
}

function isLegacyBinaryDoc(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  );
}

/**
 * Fallback for Word files that used Word's built-in numbered/lettered lists (<ol><li>)
 * without typing explicit "Câu 1:" / "A." prefixes.
 */
function synthesizeLinesFromHtmlLists(html: string): string {
  const blocks: string[] = [];
  let qCounter = 0;

  // Match outer list items that may contain nested <ol> for options
  const outerLiMatches = html.matchAll(/<ol[^>]*>([\s\S]*?)<\/ol>/gi);
  for (const olMatch of outerLiMatches) {
    const inner = olMatch[1];
    // Split top-level <li> elements if nested <ol> exists inside
    const liParts = inner.split(/<li>/i).slice(1);
    for (const part of liParts) {
      const nestedMatch = part.match(/^([\s\S]*?)<ol[^>]*>([\s\S]*?)<\/ol>([\s\S]*)$/i);
      if (nestedMatch) {
        qCounter += 1;
        const qText = nestedMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (qText) blocks.push(`Câu ${qCounter}: ${qText}`);
        const optItems = nestedMatch[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi);
        let optIdx = 0;
        for (const opt of optItems) {
          const letter = String.fromCharCode(65 + optIdx);
          const isStyled = /<(strong|b|u)\b/i.test(opt[1]);
          const optText = opt[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (optText) {
            blocks.push(`${isStyled ? '*' : ''}${letter}. ${optText}`);
            optIdx += 1;
          }
        }
        const tail = nestedMatch[3].replace(/<\/li>/gi, '').replace(/<[^>]+>/g, ' ').trim();
        if (tail) blocks.push(tail);
      }
    }
  }
  return blocks.join('\n');
}

export async function extractExamFromUploadedFile(
  fileName: string,
  buffer: Buffer
): Promise<ParsedExamFromWord> {
  const lower = fileName.toLowerCase();

  if (isLegacyBinaryDoc(buffer)) {
    throw new Error(
      'File .doc nhị phân cũ (Word 97–2003) chưa được hỗ trợ trực tiếp. Vui lòng mở bằng Word và chọn "Lưu dưới dạng .docx" (Save As .docx) rồi tải lên lại.'
    );
  }

  if (lower.endsWith('.txt')) {
    const text = buffer.toString('utf8');
    const parsed = parseExamText(text, fileName);
    if (parsed.questions.length === 0) {
      throw new Error(
        'Không nhận diện được câu hỏi trong file. Vui lòng định dạng mỗi câu bắt đầu bằng "Câu 1:", các đáp án "A. ...", "B. ..." hoặc tải file mẫu để tham khảo.'
      );
    }
    return parsed;
  }

  // Handle HTML/XML disguised .doc files saved from web/Word
  if (!isZipDocx(buffer)) {
    const textProbe = buffer.toString('utf8', 0, Math.min(buffer.length, 512)).trim();
    if (/<html|<body|<!doctype|<\?xml/i.test(textProbe)) {
      const html = buffer.toString('utf8');
      const lines = htmlToStructuredLines(html);
      const parsed = parseStructuredLinesToExam(lines, { fallbackTitle: fileName });
      if (parsed.questions.length > 0) return parsed;
    }
    throw new Error(
      'File tải lên không phải định dạng Word (.docx) hợp lệ. Vui lòng sử dụng file .docx hoặc file mẫu.'
    );
  }

  const htmlRes = await mammoth.convertToHtml(
    { buffer },
    { styleMap: ['u => u'] }
  );
  const lines = htmlToStructuredLines(htmlRes.value);
  let parsed = parseStructuredLinesToExam(lines, { fallbackTitle: fileName });

  // Fallback to raw text if HTML chunking missed something
  if (parsed.questions.length === 0) {
    const rawRes = await mammoth.extractRawText({ buffer });
    parsed = parseExamText(rawRes.value, fileName);
  }

  // Fallback for Word nested <ol> lists
  if (parsed.questions.length === 0 && /<ol[^>]*>/i.test(htmlRes.value)) {
    const synthText = synthesizeLinesFromHtmlLists(htmlRes.value);
    if (synthText.trim()) {
      parsed = parseExamText(synthText, fileName);
    }
  }

  if (parsed.questions.length === 0) {
    throw new Error(
      'Không tìm thấy câu hỏi nào trong file Word. Hãy đảm bảo mỗi câu bắt đầu bằng "Câu 1:", "Câu 2:"... và các lựa chọn bắt đầu bằng "A.", "B.", "C.", "D.".'
    );
  }

  return parsed;
}

export async function generateSampleExamDocxBuffer(): Promise<Buffer> {
  const lines: Array<{ text: string; bold?: boolean; heading?: boolean }> = [
    { text: 'TRƯỜNG ĐẠI HỌC NGHỆ AN', bold: true },
    { text: 'Đề thi: Đề mẫu Nhập nhanh từ Microsoft Word', bold: true, heading: true },
    { text: 'Mô tả: Đề kiểm tra kiến thức nền tảng Công nghệ Thông tin (tạo tự động từ file .docx)' },
    { text: 'Thời gian: 30 phút' },
    { text: 'Điểm đạt: 5.0' },
    { text: '' },
    { text: 'Câu 1 (2 điểm): Giao thức nào dùng để truyền tải trang web có mã hóa TLS/SSL?', bold: true },
    { text: 'A. HTTP' },
    { text: '*B. HTTPS' },
    { text: 'C. FTP' },
    { text: 'D. Telnet' },
    { text: 'Giải thích: HTTPS kết hợp HTTP và TLS/SSL để bảo mật dữ liệu truyền tải.' },
    { text: '' },
    { text: 'Câu 2 (2.5 điểm) [Nhiều đáp án]: Những phương thức HTTP nào thường dùng để đọc hoặc cập nhật tài nguyên REST?', bold: true },
    { text: 'A. GET' },
    { text: 'B. PUT' },
    { text: 'C. PING' },
    { text: 'D. TRACE' },
    { text: 'Đáp án: A, B' },
    { text: 'Giải thích: GET dùng để truy vấn và PUT dùng để cập nhật toàn phần tài nguyên.' },
    { text: '' },
    { text: 'Câu 3 (1.5 điểm): Thuộc tính HttpOnly giúp ngăn chặn JavaScript đọc cookie phiên đăng nhập.', bold: true },
    { text: 'A. Đúng' },
    { text: 'B. Sai' },
    { text: 'Đáp án: Đúng' },
    { text: 'Giải thích: Cookie có cờ HttpOnly không thể truy cập qua document.cookie.' },
    { text: '' },
    { text: 'Câu 4 (4 điểm) [Tự luận]: Trình bày nguyên lý hoạt động của JWT và các lưu ý bảo mật khi lưu token.', bold: true },
    { text: 'Giải thích: Cần nêu đủ 3 phần Header, Payload, Signature và cách phòng tránh lộ token.' },
  ];

  const doc = new Document({
    sections: [
      {
        children: lines.map(
          (item) =>
            new Paragraph({
              heading: item.heading ? HeadingLevel.HEADING_2 : undefined,
              spacing: { after: 100 },
              children: [
                new TextRun({
                  text: item.text,
                  bold: Boolean(item.bold),
                  size: item.heading ? 28 : 24,
                }),
              ],
            })
        ),
      },
    ],
  });

  return Packer.toBuffer(doc);
}
