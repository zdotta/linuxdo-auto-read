import { load } from 'cheerio'

export type LoginSnapshot = {
  action: string
  csrfToken: string
  hiddenFields: Record<string, string>
}

export type SecondFactorFormSnapshot = {
  action: string
  tokenFieldName: string
  hiddenFields: Record<string, string>
}

function toAbsoluteUrl(baseUrl: string, action: string): string {
  return new URL(action || '/session', baseUrl).toString()
}

function readHiddenFields(root: ReturnType<typeof load>, formSelector: string): Record<string, string> {
  const hiddenFields: Record<string, string> = {}
  root(`${formSelector} input[type="hidden"]`).each((_, element) => {
    const name = root(element).attr('name')
    if (!name) return
    hiddenFields[name] = root(element).attr('value') || ''
  })
  return hiddenFields
}

export function extractLoginSnapshot(html: string, baseUrl: string): LoginSnapshot {
  const $ = load(html)
  const form = $('form').first()

  return {
    action: toAbsoluteUrl(baseUrl, form.attr('action') || '/session'),
    csrfToken:
      $('meta[name="csrf-token"]').attr('content') ||
      $('input[name="authenticity_token"]').attr('value') ||
      '',
    hiddenFields: readHiddenFields($, 'form:first'),
  }
}

export function extractSecondFactorForm(
  html: string,
  baseUrl: string
): SecondFactorFormSnapshot | null {
  const $ = load(html)
  const form = $('form')
    .filter((_, element) => {
      return (
        $(element).find('input:not([type="hidden"])[name*="factor"], input:not([type="hidden"])[name*="otp"], input:not([type="hidden"])[name*="token"]').length >
        0
      )
    })
    .first()

  if (!form.length) return null

  const tokenInput = form
    .find('input:not([type="hidden"])[name*="factor"], input:not([type="hidden"])[name*="otp"], input:not([type="hidden"])[name*="token"]')
    .first()
  const tokenFieldName = tokenInput.attr('name')
  if (!tokenFieldName) return null

  const hiddenFields: Record<string, string> = {}
  form.find('input[type="hidden"]').each((_, element) => {
    const name = $(element).attr('name')
    if (!name) return
    hiddenFields[name] = $(element).attr('value') || ''
  })

  return {
    action: toAbsoluteUrl(baseUrl, form.attr('action') || '/session'),
    tokenFieldName,
    hiddenFields,
  }
}
