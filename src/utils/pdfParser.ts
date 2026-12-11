import * as pdfjsLib from 'pdfjs-dist';
import type { DraftQuestion } from '../types/models';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface ExtractedPageImage {
  pageNumber: number;
  dataUrl: string;
}

export interface PdfExtractionResult {
  rawText: string;
  pageCount: number;
  isScannedOrEmpty: boolean;
  questions: DraftQuestion[];
  extractedImages: ExtractedPageImage[];
  parseNotes: string[];
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
}

function reconstructLinesFromItems(items: PositionedItem[]): string[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => {
    const yDiff = b.y - a.y;
    if (Math.abs(yDiff) > 3.5) return yDiff;
    return a.x - b.x;
  });

  const lines: string[] = [];
  let currentY = sorted[0].y;
  let currentTokens: PositionedItem[] = [];

  for (const item of sorted) {
    if (Math.abs(item.y - currentY) <= 4.5) {
      currentTokens.push(item);
    } else {
      currentTokens.sort((a, b) => a.x - b.x);
      const line = currentTokens
        .map((t) => t.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) lines.push(line);
      currentY = item.y;
      currentTokens = [item];
    }
  }

  if (currentTokens.length > 0) {
    currentTokens.sort((a, b) => a.x - b.x);
    const line = currentTokens
      .map((t) => t.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (line) lines.push(line);
  }

  return lines;
}

async function extractImagesFromPage(
  page: pdfjsLib.PDFPageProxy,
  pageNumber: number
): Promise<ExtractedPageImage[]> {
  const images: ExtractedPageImage[] = [];
  try {
    const ops = await page.getOperatorList();
    const seen = new Set<string>();
    const OPS = pdfjsLib.OPS;

    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      if (fn === OPS.paintImageXObject && ops.argsArray[i]?.[0]) {
        const imgName = String(ops.argsArray[i][0]);
        if (seen.has(imgName)) continue;
        seen.add(imgName);

        try {
          const imgObj = await new Promise<{
            width: number;
            height: number;
            data?: Uint8ClampedArray | Uint8Array;
            bitmap?: ImageBitmap;
          } | null>((resolve) => {
            const timeout = setTimeout(() => resolve(null), 800);
            page.objs.get(imgName, (obj: unknown) => {
              clearTimeout(timeout);
              resolve((obj as {
                width: number;
                height: number;
                data?: Uint8ClampedArray | Uint8Array;
                bitmap?: ImageBitmap;
              }) || null);
            });
          });

          if (!imgObj || imgObj.width < 24 || imgObj.height < 24) continue;

          const canvas = document.createElement('canvas');
          const maxDim = 700;
          const scale = Math.min(1, maxDim / Math.max(imgObj.width, imgObj.height));
          canvas.width = Math.max(1, Math.round(imgObj.width * scale));
          canvas.height = Math.max(1, Math.round(imgObj.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          if (imgObj.bitmap) {
            ctx.drawImage(imgObj.bitmap, 0, 0, canvas.width, canvas.height);
          } else if (imgObj.data) {
            const tmp = document.createElement('canvas');
            tmp.width = imgObj.width;
            tmp.height = imgObj.height;
            const tctx = tmp.getContext('2d');
            if (!tctx) continue;

            const pixelCount = imgObj.width * imgObj.height;
            const rgba = new Uint8ClampedArray(pixelCount * 4);
            if (imgObj.data.length === pixelCount * 4) {
              rgba.set(imgObj.data);
            } else if (imgObj.data.length === pixelCount * 3) {
              for (let p = 0, q = 0; p < imgObj.data.length; p += 3, q += 4) {
                rgba[q] = imgObj.data[p];
                rgba[q + 1] = imgObj.data[p + 1];
                rgba[q + 2] = imgObj.data[p + 2];
                rgba[q + 3] = 255;
              }
            } else if (imgObj.data.length === pixelCount) {
              for (let p = 0, q = 0; p < imgObj.data.length; p += 1, q += 4) {
                const v = imgObj.data[p];
                rgba[q] = v;
                rgba[q + 1] = v;
                rgba[q + 2] = v;
                rgba[q + 3] = 255;
              }
            } else {
              continue;
            }
            const imgData = new ImageData(rgba, imgObj.width, imgObj.height);
            tctx.putImageData(imgData, 0, 0);
            ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
          } else {
            continue;
          }

          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          if (dataUrl.length <= 450000) {
            images.push({ pageNumber, dataUrl });
          }
        } catch {
          // Ignore single image failure
        }
      }
    }
  } catch {
    // Ignore page operator extraction failure
  }
  return images;
}

function splitInlineOptions(line: string): string[] {
  // Handle single-line options like "A. Merah  B. Kuning  C. Hijau  D. Biru"
  const inlineRegex = /(?:^|\s)([A-Da-d])[\.\)]\s+/g;
  const matches = [...line.matchAll(inlineRegex)];
  if (matches.length <= 1) return [line];

  const parts: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index ?? 0;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? line.length) : line.length;
    const chunk = line.slice(start, end).trim();
    if (chunk) parts.push(chunk);
  }
  if (matches[0].index && matches[0].index > 0) {
    const prefix = line.slice(0, matches[0].index).trim();
    if (prefix) parts.unshift(prefix);
  }
  return parts;
}

export function parseQuestionsFromText(rawText: string): {
  questions: DraftQuestion[];
  parseNotes: string[];
} {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const expandedLines: string[] = [];
  for (const line of rawLines) {
    // Ignore isolated page number headers/footers like "Halaman 1" or "- 2 -"
    if (/^(?:halaman\s+\d+(?:\s+dari\s+\d+)?|-\s*\d+\s*-|\d+)$/i.test(line)) {
      continue;
    }
    expandedLines.push(...splitInlineOptions(line));
  }

  const questionStartRe = /^(?:soal\s+|nomor\s+|no\.?\s*)?(\d{1,3})[\.\)]\s+(.+)$/i;
  const optionStartRe = /^([A-Da-d])[\.\)]\s*(.*)$/;

  interface WorkingQuestion {
    order: number;
    questionLines: string[];
    options: Partial<Record<'A' | 'B' | 'C' | 'D', string[]>>;
    currentOpt: 'A' | 'B' | 'C' | 'D' | null;
  }

  const workingList: WorkingQuestion[] = [];
  let current: WorkingQuestion | null = null as WorkingQuestion | null;

  for (const line of expandedLines) {
    const prevQuestion: WorkingQuestion | null = current;
    const qMatch = line.match(questionStartRe);
    // Avoid mistaking e.g. "2026." year continuation inside an option when options already started unless it's clearly sequential
    const parsedNum = qMatch ? Number(qMatch[1]) : NaN;
    const isLikelyQuestionStart =
      qMatch &&
      parsedNum >= 1 &&
      parsedNum <= 250 &&
      (prevQuestion === null ||
        parsedNum === prevQuestion.order + 1 ||
        Boolean(prevQuestion.options.B || prevQuestion.options.C || prevQuestion.options.D));

    if (isLikelyQuestionStart && qMatch) {
      if (current) workingList.push(current);
      current = {
        order: parsedNum,
        questionLines: [qMatch[2].trim()],
        options: {},
        currentOpt: null,
      };
      continue;
    }

    const optMatch = line.match(optionStartRe);
    if (optMatch && current) {
      const letter = optMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      current.currentOpt = letter;
      if (!current.options[letter]) {
        current.options[letter] = [];
      }
      if (optMatch[2].trim()) {
        current.options[letter]!.push(optMatch[2].trim());
      }
      continue;
    }

    if (current) {
      if (current.currentOpt) {
        current.options[current.currentOpt] = current.options[current.currentOpt] || [];
        current.options[current.currentOpt]!.push(line);
      } else {
        current.questionLines.push(line);
      }
    }
  }

  if (current) workingList.push(current);

  const parseNotes: string[] = [];
  if (workingList.length === 0) {
    parseNotes.push(
      'Struktur nomor soal (1., 2., ...) dan pilihan (A., B., C., D.) belum terdeteksi otomatis. Silakan gunakan Teks Mentah PDF untuk menyusun soal secara manual.'
    );
  }

  const questions: DraftQuestion[] = workingList.map((wq, index) => {
    const optionA = (wq.options.A || []).join(' ').trim();
    const optionB = (wq.options.B || []).join(' ').trim();
    const optionC = (wq.options.C || []).join(' ').trim();
    const optionD = (wq.options.D || []).join(' ').trim();
    const questionText = wq.questionLines.join(' ').trim();

    const warnings: string[] = [];
    if (!questionText) warnings.push('Teks soal kosong');
    if (!optionA) warnings.push('Pilihan A belum lengkap');
    if (!optionB) warnings.push('Pilihan B belum lengkap');
    if (!optionC) warnings.push('Pilihan C belum lengkap');
    if (!optionD) warnings.push('Pilihan D belum lengkap');
    warnings.push('Kunci jawaban wajib dipilih manual');

    return {
      tempId: `draft_${index + 1}_${Date.now()}`,
      order: index + 1,
      questionText,
      optionA,
      optionB,
      optionC,
      optionD,
      correctAnswer: '',
      warnings,
    };
  });

  return { questions, parseNotes };
}

export async function extractPdfQuestions(file: File): Promise<PdfExtractionResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  const extractedImages: ExtractedPageImage[] = [];
  let totalCharCount = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    const positioned: PositionedItem[] = [];

    for (const item of textContent.items) {
      if ('str' in item && item.str.trim().length > 0) {
        positioned.push({
          str: item.str,
          x: item.transform[4] ?? 0,
          y: item.transform[5] ?? 0,
        });
      }
    }

    const lines = reconstructLinesFromItems(positioned);
    const pageStr = lines.join('\n');
    totalCharCount += pageStr.replace(/\s+/g, '').length;
    if (pageStr) pageTexts.push(pageStr);

    const imgs = await extractImagesFromPage(page, p);
    extractedImages.push(...imgs);
  }

  const rawText = pageTexts.join('\n\n');
  const isScannedOrEmpty = totalCharCount < 25;

  if (isScannedOrEmpty) {
    return {
      rawText,
      pageCount: pdf.numPages,
      isScannedOrEmpty: true,
      questions: [],
      extractedImages,
      parseNotes: [
        'Dokumen PDF tidak mengandung teks yang dapat diekstrak (kemungkinan berupa hasil scan atau gambar). Gunakan file PDF berbasis teks.',
      ],
    };
  }

  const { questions, parseNotes } = parseQuestionsFromText(rawText);
  return {
    rawText,
    pageCount: pdf.numPages,
    isScannedOrEmpty: false,
    questions,
    extractedImages,
    parseNotes,
  };
}
