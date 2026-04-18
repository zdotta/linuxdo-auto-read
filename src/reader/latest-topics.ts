import type { Page } from 'playwright'

export type LatestTopicCandidate = {
  topicId: string
  title: string
  href: string
  index: number
  hasLink: boolean
  isPinned: boolean
}

function normalizeTitle(value: unknown): string {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function isCategoryIntroTitle(value: unknown): boolean {
  const title = normalizeTitle(value)
  return /^关于[“"].+[”"]类别$/.test(title) || /^关于.+类别$/.test(title)
}

export function buildReadableTopicQueue(
  rows: LatestTopicCandidate[],
  input: { consumedTopicIds?: string[]; recentTopicIds?: string[] } = {}
): LatestTopicCandidate[] {
  const consumed = new Set((input.consumedTopicIds || []).map(String))
  const recent = new Set((input.recentTopicIds || []).map(String))

  return rows.filter(
    (row) =>
      row.hasLink &&
      !row.isPinned &&
      !isCategoryIntroTitle(row.title) &&
      !consumed.has(row.topicId) &&
      !recent.has(row.topicId)
  )
}

export async function collectLatestTopicCandidates(page: Page): Promise<LatestTopicCandidate[]> {
  return page.evaluate(() =>
    Array.from(
      document.querySelectorAll('.topic-list-body tr.topic-list-item, .topic-list-body tr.latest-topic-list-item')
    ).map((row, index) => {
      const link =
        row.querySelector('a.raw-link') ||
        row.querySelector('a.title') ||
        row.querySelector('.main-link a.raw-topic-link') ||
        row.querySelector('.main-link a.title')

      const rawHref = String(link?.getAttribute('href') || '').trim()
      const href = rawHref ? new URL(rawHref, window.location.origin).toString() : ''
      const topicId = String(
        row.getAttribute('data-topic-id') || href.match(/\/t\/(?:[^/]+\/)?(\d+)(?:[/?#]|$)/)?.[1] || ''
      ).trim()

      return {
        topicId,
        title: String(link?.textContent || row.getAttribute('data-topic-title') || '').trim(),
        href,
        index,
        hasLink: !!link,
        isPinned: row.classList.contains('pinned'),
      }
    })
  )
}
