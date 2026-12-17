// A review threshold, not a storage constraint. Readers, editors, hashing and
// restore operations must continue to accept manually approved long documents.
export const AUTOMATIC_BODY_CHARS = 200_000
export const DOCUMENT_REQUEST_BYTES = 4 * 1024 * 1024
export const DOCUMENT_PAGE_BYTES = 8 * 1024 * 1024

export function lengthReviewNote(length: number, previous?: number): string {
  const size = previous === undefined ? `新文档正文 ${length} 个字符` : `原文 ${previous} 个字符，本次合并后 ${length} 个字符`
  return `提交时${size}，超过自动回写上限 ${AUTOMATIC_BODY_CHARS} 个字符。内容已完整保留，请单独确认写入或编辑后保存。`
}
