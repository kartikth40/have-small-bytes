import 'next-auth'
import 'next-auth/jwt'

declare module 'next-auth' {
  interface User {
    avatarId?: string | null
  }
  interface Session {
    readerId?: number
    avatarId?: string | null
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    readerId?: number
    displayName?: string
    avatarId?: string | null
  }
}
