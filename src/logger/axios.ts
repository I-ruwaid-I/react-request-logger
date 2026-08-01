import { createRequestLogger } from './logger'
import type { HttpEntry, RequestLogger, RequestLoggerOptions } from './types'

type AxiosConfig = {
  method?: string
  url?: string
  headers?: Record<string, unknown>
  data?: unknown
  _ggStart?: number
}

type AxiosResponse = {
  config: AxiosConfig
  status: number
  statusText: string
  headers: Record<string, unknown>
  data?: unknown
}

type AxiosError = {
  config?: AxiosConfig
  response?: AxiosResponse
  message?: string
}

type AxiosLike = {
  interceptors: {
    request: { use: (onFulfilled: (config: AxiosConfig) => AxiosConfig) => void }
    response: {
      use: (
        onFulfilled: (response: AxiosResponse) => unknown,
        onRejected: (error: AxiosError) => unknown,
      ) => void
    }
  }
}

export function attachAxiosLogger(
  instance: unknown,
  options: RequestLoggerOptions = {},
): RequestLogger {
  const logger = createRequestLogger(options)
  const axios = instance as AxiosLike

  axios.interceptors.request.use((config) => {
    config._ggStart = Date.now()
    return config
  })

  axios.interceptors.response.use(
    (response) => {
      logger.log(buildEntry(response.config, response, undefined))
      return response
    },
    (error: AxiosError) => {
      logger.log(buildEntry(error.config, error.response, error))
      return Promise.reject(error)
    },
  )

  return logger
}

function buildEntry(
  config: AxiosConfig | undefined,
  response: AxiosResponse | undefined,
  error: AxiosError | undefined,
): Omit<HttpEntry, 'id' | 'timestamp'> {
  const started = config?._ggStart ?? Date.now()
  const status = response?.status ?? error?.response?.status

  return {
    level: error ? (status ? 'warn' : 'error') : response && response.status >= 400 ? 'warn' : 'info',
    method: (config?.method ?? 'get').toUpperCase(),
    url: config?.url ?? error?.config?.url ?? '',
    status,
    statusText: response?.statusText ?? error?.response?.statusText,
    durationMs: Date.now() - started,
    request: {
      headers: config?.headers as Record<string, string> | undefined,
      body: config?.data,
    },
    response: {
      headers: response?.headers as Record<string, string> | undefined,
      body: response?.data ?? error?.response?.data,
    },
    error: error as unknown,
  }
}
