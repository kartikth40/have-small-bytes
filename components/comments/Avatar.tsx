'use client'

/** Round avatar from `/avatars/<avatarId>.svg`, or the first letter of the name when there is none. */
export function Avatar({ avatarId, name, size }: { avatarId: string | null | undefined; name: string; size: number }) {
  if (avatarId && /^[\w-]+$/.test(avatarId)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/avatars/${avatarId}.svg`}
        width={size}
        height={size}
        alt=""
        style={{ borderRadius: '50%', display: 'block', flex: 'none' }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 'none',
        background: 'var(--surface-2)',
        color: 'var(--text)',
        border: '1px solid var(--border)',
        boxSizing: 'border-box',
        fontSize: Math.round(size * 0.5),
        fontWeight: 600,
        textTransform: 'uppercase',
      }}
    >
      {Array.from(name.trim())[0] ?? ''}
    </span>
  )
}
