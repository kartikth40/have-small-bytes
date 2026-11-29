/**
 * Password reset code email: plain text plus a matching, deliberately simple HTML version.
 * Server-only module.
 *
 * Written to land in the inbox:
 * - multipart text + HTML with the same wording (HTML-only mail scores worse with spam filters);
 * - no images, no tracking, no external CSS or fonts, inline styles, one table, small size;
 * - a single link, to the site itself (same domain as the sender);
 * - personal, transactional wording, no marketing words.
 *
 * Easy to copy: the code is one unbroken run of digits (spacing is done with letter-spacing,
 * never with characters), so a double tap or double click selects all of it. It is also in the
 * subject and the preview line, so it can be read straight from the notification.
 */
import 'server-only'

import { BRAND } from '@/lib/brand'

export type ResetCodeEmail = { subject: string; text: string; html: string }

const escape = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export function resetCodeEmail(input: { code: string; minutes: number; name?: string | null; siteUrl: string }): ResetCodeEmail {
  const site = input.siteUrl.replace(/\/+$/, '')
  const host = site.replace(/^https?:\/\//, '')
  const name = input.name?.trim() || null
  const greeting = name ? `Hi ${name},` : 'Hi,'
  const blog = `${BRAND.name}'s blog`

  const subject = `${input.code} is your password reset code`

  const text = [
    greeting,
    '',
    `Use this code to reset your password on ${blog}:`,
    '',
    input.code,
    '',
    `It expires in ${input.minutes} minutes and works once.`,
    '',
    "If you didn't ask for this, ignore this email. Your password stays the same.",
    '',
    '—',
    `${BRAND.name} · ${host}`,
  ].join('\n')

  // Colours are mid-tones that stay readable when mail apps invert them for dark mode.
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
  const mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace"
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your code is ${input.code}. It expires in ${input.minutes} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f5;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
<tr><td style="padding:32px 32px 8px;font-family:${font};color:#18181b;">
<p style="margin:0 0 4px;font-size:13px;color:#71717a;">${escape(BRAND.name)}</p>
<h1 style="margin:0 0 20px;font-size:20px;line-height:28px;font-weight:600;">Reset your password</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:24px;">${escape(greeting)} use this code to reset your password on ${escape(blog)}:</p>
</td></tr>
<tr><td align="center" style="padding:0 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f5;border:1px solid #e4e4e7;border-radius:8px;">
<tr><td style="padding:14px 24px;font-family:${mono};font-size:30px;line-height:36px;font-weight:600;letter-spacing:6px;color:#18181b;-webkit-user-select:all;user-select:all;">${input.code}</td></tr>
</table>
</td></tr>
<tr><td style="padding:20px 32px 28px;font-family:${font};color:#3f3f46;">
<p style="margin:0 0 12px;font-size:14px;line-height:22px;">It expires in <strong>${input.minutes} minutes</strong> and works once.</p>
<p style="margin:0;font-size:14px;line-height:22px;color:#71717a;">If you didn't ask for this, ignore this email. Your password stays the same.</p>
</td></tr>
</table>
<p style="margin:16px 0 0;font-family:${font};font-size:12px;line-height:18px;color:#a1a1aa;">${escape(BRAND.name)} · <a href="${escape(site)}" style="color:#a1a1aa;text-decoration:underline;">${escape(host)}</a></p>
</td></tr>
</table>
</body>
</html>`

  return { subject, text, html }
}
