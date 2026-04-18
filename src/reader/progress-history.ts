import fs from 'node:fs'
import path from 'node:path'

export function loadRecentTopicIds(dataDir: string): string[] {
  const filePath = path.join(dataDir, 'state', 'recent-topic-ids.json')
  if (!fs.existsSync(filePath)) return []

  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { recentTopicIds?: unknown[] }
  const seen = new Set<string>()
  const result: string[] = []

  for (const value of parsed.recentTopicIds || []) {
    const normalized = String(value || '').trim()
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    result.push(normalized)
  }

  return result.slice(-1000)
}

export function recordRecentTopicId(dataDir: string, current: string[], topicId: string): string[] {
  const filePath = path.join(dataDir, 'state', 'recent-topic-ids.json')
  const next = [...current.filter((value) => value !== topicId), topicId].slice(-1000)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify({ recentTopicIds: next }, null, 2), 'utf8')
  return next
}

export function appendRunHistory(
  dataDir: string,
  input: { startedAt: Date; endedAt: Date; readCount: number; exitReason: string }
): void {
  const filePath = path.join(dataDir, 'logs', 'read-history.txt')
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.appendFileSync(
    filePath,
    [
      '==============================',
      `开始时间: ${input.startedAt.toISOString()}`,
      `结束时间: ${input.endedAt.toISOString()}`,
      `本次阅读帖子数: ${input.readCount}`,
      `结束原因: ${input.exitReason}`,
      '==============================',
      '',
    ].join('\n'),
    'utf8'
  )
}
