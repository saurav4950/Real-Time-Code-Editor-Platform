const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080'
const TOKEN_KEY = 'pairwise_access_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)

export async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let response
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) })
  } catch {
    throw new Error(`Could not reach the Pairwise API at ${API_URL}. Start the Spring Boot backend and check VITE_API_URL.`)
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.detail || body?.message || `Request failed (${response.status}).`)
  return body
}

export const apiUrl = API_URL
