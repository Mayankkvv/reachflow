import { useEffect, useState } from 'react'
import * as authApi from '../api/auth.js'
import { AuthContext } from './auth-context.js'

export default function AuthProvider({ children }) {
  // status: 'loading' | 'authenticated' | 'guest' | 'error'
  const [auth, setAuth] = useState({ status: 'loading', user: null })
  const [attempt, setAttempt] = useState(0)

  // On page load, ask the server whether the cookie is still valid
  useEffect(() => {
    const controller = new AbortController()

    authApi
      .getCurrentUser(controller.signal)
      .then((user) => setAuth({ status: 'authenticated', user }))
      .catch((error) => {
        if (controller.signal.aborted) return
        const status = error.response?.status === 401 ? 'guest' : 'error'
        setAuth({ status, user: null })
      })

    return () => controller.abort()
  }, [attempt])

  async function login(credentials) {
    const user = await authApi.login(credentials)
    setAuth({ status: 'authenticated', user })
  }

  async function register(details) {
    await authApi.register(details)
    await login({ email: details.email, password: details.password })
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch (error) {
      // 401 means the session had already ended, which is fine
      if (error.response?.status !== 401) throw error
    }
    setAuth({ status: 'guest', user: null })
  }

  function retry() {
    setAuth({ status: 'loading', user: null })
    setAttempt((count) => count + 1)
  }

  return <AuthContext value={{ ...auth, login, register, logout, retry }}>{children}</AuthContext>
}