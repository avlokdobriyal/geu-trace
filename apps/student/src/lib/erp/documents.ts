/**
 * Official documents straight from the ERP, saved on the phone and opened in the system viewer
 * (Quick Look on iOS, the PDF app on Android). Nothing is uploaded anywhere.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { call, callPdf } from './client';

export type DocKind =
  | { kind: 'id-card' }
  | { kind: 'receipt'; bookId: number; receiptModeId: number; number: string }
  | { kind: 'admit-card'; semester: number }
  | { kind: 'marksheet'; semester: number; grade?: boolean }
  | { kind: 'notice'; id: number };

function request(d: Exclude<DocKind, { kind: 'notice' }>): { path: string; body: unknown; name: string } {
  switch (d.kind) {
    case 'id-card':
      return { path: '/Student/Dashboard_PrintIDCardPdf', body: {}, name: 'GEHU-ID-card.pdf' };
    case 'receipt':
      return {
        path: '/Student/Receipt_PrintReceiptPdf',
        body: { RegID: 0, UserLoginID: 0, SYID: 0, CollegeID: 0, IsNewStudent: 0, BookID: d.bookId,
          ReceiptModeID: d.receiptModeId, ClientID: '022' },
        name: `Fee-receipt-${d.number.replace(/[^\w-]+/g, '_') || d.receiptModeId}.pdf`,
      };
    case 'admit-card':
      return {
        path: '/Student/AdmitCard_PrintAdmitCardPdf',
        body: { RegID: 0, UserLoginID: 0, ExamType: 1, YearSem: String(d.semester), BackSettingID: 0, MarksType: 2 },
        name: `Admit-card-sem-${d.semester}.pdf`,
      };
    case 'marksheet':
      return {
        path: d.grade ? '/Student/StudentExamResult_GradeMarksheet' : '/Student/StudentExamResult_Marksheet',
        body: { YearSem: d.semester },
        name: `${d.grade ? 'Grade-card' : 'Marksheet'}-sem-${d.semester}.pdf`,
      };
  }
}

/** A notice comes back as base64 inside JSON, with its file type. */
async function saveNotice(id: number): Promise<{ file: File; mime: string }> {
  const r = await call<{ Circular?: string; ImageExtension?: string }>('/studentlogin/Get_CircularFile', { CirID: id });
  const b64 = (r?.Circular ?? '').replace(/^data:[^;]+;base64,/, '');
  if (!b64) throw new Error('The ERP has no file attached to this notice.');
  const ext = (r?.ImageExtension || '.pdf').toLowerCase().replace(/^([^.])/, '.$1');
  const mime = ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : 'image/jpeg';
  const file = new File(Paths.cache, `Notice-${id}${ext}`);
  file.create({ overwrite: true });
  await file.write(b64, { encoding: 'base64' });
  return { file, mime };
}

/** Download from the ERP, save to the app's cache, open it. Throws ErpError with the ERP's message. */
export async function openDocument(d: DocKind): Promise<void> {
  if (d.kind === 'notice') {
    const { file, mime } = await saveNotice(d.id);
    if (await file.canPreview().catch(() => false)) await file.preview();
    else if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: mime });
    return;
  }
  const { path, body, name } = request(d);
  const bytes = await callPdf(path, body);
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(new Uint8Array(bytes));
  if (await file.canPreview().catch(() => false)) {
    await file.preview();
  } else if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: name });
  }
}
