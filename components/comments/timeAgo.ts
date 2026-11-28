/** Compact relative time: "5 min", "3 hrs", "2 days", "1 month", "2 years". */
export function timeAgo(createdAt: string): string {
  const time = new Date(createdAt).getTime()
  if (Number.isNaN(time)) return ''
  const hrs = Math.max(0, (Date.now() - time) / (1000 * 60 * 60))

  if (hrs < 1) return `${Math.round(hrs * 60)} min`
  if (hrs === 1) return '1 hr'
  if (hrs < 24) return `${Math.round(hrs)} hrs`
  if (hrs === 24) return '1 day'
  if (hrs < 24 * 30) return `${Math.round(hrs / 24)} days`
  if (hrs < 24 * 30 * 2) return '1 month'
  if (hrs < 24 * 30 * 12) return `${Math.round(hrs / (24 * 30))} months`
  if (hrs < 24 * 30 * 12 * 2) return '1 year'
  return `${Math.round(hrs / (24 * 30 * 12))} years`
}
