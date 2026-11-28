/**
 * Records one error entry for a stored node or block that has no renderer or failed to render
 * (Requirement 3.11). Server only. Logs the article id and the block type, never content.
 */
export function logRenderError({
  articleId,
  blockType,
}: {
  articleId: string | number | null | undefined
  blockType: string
}): void {
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'richtext.render',
      articleId: articleId ?? null,
      blockType,
    }),
  )
}
