/** Shared with CookMode / PairSession for prep lines & cook steps from markdown or structured fields */

export function cleanStepText(text) {
  if (!text) return ''
  return String(text)
    .replace(/【\s*参见图[^】]*】/g, '')
    .replace(/\[\s*参见图[^\]]*\]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function extractPrepItemsFromContent(content) {
  if (!content) return []
  const startMarkers = ['## 必备原料和工具', '## 原料和工具', '## 必备原料', '## 原料']
  const endMarkers = ['## 计算', '## 操作', '## 步骤', '## 附加内容']
  let section = content
  const start = startMarkers
    .map((m) => content.indexOf(m))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0]
  if (start >= 0) {
    section = content.slice(start)
  }
  let end = section.length
  for (const marker of endMarkers) {
    const idx = section.indexOf(marker)
    if (idx > 0 && idx < end) end = idx
  }
  section = section.slice(0, end)
  return section
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.replace(/^-+\s*/, '').replace(/!\[[^\]]*]\([^)]+\)/g, '').trim())
    .filter(Boolean)
}

export function extractStepsFromContent(content) {
  if (!content) return []
  const startMarkers = ['## 操作', '## 步骤', '## 做法']
  const endMarkers = ['## 附加内容', '## 小贴士', '## 注意事项']
  let section = content
  const start = startMarkers
    .map((m) => content.indexOf(m))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0]
  if (start >= 0) {
    section = content.slice(start)
  }
  let end = section.length
  for (const marker of endMarkers) {
    const idx = section.indexOf(marker)
    if (idx > 0 && idx < end) end = idx
  }
  section = section.slice(0, end)
  return section
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- ') || /^\d+[.)、]\s*/.test(line))
    .map((line) =>
      line
        .replace(/^-+\s*/, '')
        .replace(/^\d+[.)、]\s*/, '')
        .replace(/!\[[^\]]*]\([^)]+\)/g, '')
        .trim()
    )
    .filter(Boolean)
}
