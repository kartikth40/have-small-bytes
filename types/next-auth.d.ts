import 'next-auth'
import 'next-auth/jwt'

declare module 'next-auth' {
  interface User {
    avatarId?: string | null
  }
  interface Session {
    readerId?: number
    avatarId?: string | null
    /** Pseudonymous Google Analytics user_id (lib/auth/authOptions.ts). */
    analyticsId?: string
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    readerId?: number
    displayName?: string
    avatarId?: string | null
  }
}
