import { useMemo } from 'react'
import { useSettings } from '@/lib/settings'
import { createApi, type Api } from './client'

/** The typed Management API client for the saved token and base URL. */
export function useApi(): Api {
  const { token, apiBaseUrl } = useSettings()
  return useMemo(() => createApi({ baseUrl: apiBaseUrl, token: token ?? '' }), [apiBaseUrl, token])
}
