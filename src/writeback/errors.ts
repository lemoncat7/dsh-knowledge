const legacyDirectFailure = 'knowledge server rejected candidates/direct: internal knowledge API error'
export const LEGACY_DIRECT_HINT = '知识库直接回写失败。旧版服务未记录具体原因。请检查目标正文是否接近旧版 5 万字符上限，升级中央知识库后在原客户端重试。'

/** Older servers discarded the underlying exception. Keep that uncertainty
 * visible and leave the stored failure and its retry plan untouched. */
export function describeWritebackError(message: string): string {
  return message === legacyDirectFailure ? LEGACY_DIRECT_HINT : message
}
