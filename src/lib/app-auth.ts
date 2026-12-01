import 'server-only'
import { cookies } from 'next/headers'
import { getPayloadClient } from './payload'

export function createAppAuth(collection: 'users') {
  const options = { httpOnly: true, secure: true, sameSite: 'none' as const, partitioned: true, path: '/' }
  return {
    async currentUser() {
      const token = (await cookies()).get('app-session')?.value
      if (!token) return null
      const payload = await getPayloadClient()
      const { user } = await payload.auth({ headers: new Headers({ Authorization: `JWT ${token}` }) })
      return user?.collection === collection ? user : null
    },
    async login(email: string, password: string) {
      const payload = await getPayloadClient()
      const result = await payload.login({ collection, overrideAccess: false, data: { email, password } })
      if (!result.token) throw new Error('Unable to create app session.')
      ;(await cookies()).set('app-session', result.token, { ...options, maxAge: 604800 })
    },
    async logout() {
      // Remove only this app's cookie. Payload Admin authentication is independent.
      ;(await cookies()).set('app-session', '', { ...options, maxAge: 0 })
    },
  }
}

export const appAuth = createAppAuth('users')
