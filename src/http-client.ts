import fetch from "node-fetch";
import type { RequestInit, Response } from "node-fetch";

export interface HttpResponse<T = unknown> {
  finalPath?: string;
  data: T;
  status: number;
  statusText: string;
  headers: Record<string, string>;
}

export interface HttpRequestConfig {
  url: string;
  method: string;
  headers: Record<string, string | undefined>;
  timeout: number;
}

type RequestInterceptorFn = (
  config: HttpRequestConfig,
) => HttpRequestConfig | Promise<HttpRequestConfig>;

type ResponseInterceptorSuccessFn<T = unknown> = (
  response: HttpResponse<T>,
) => HttpResponse<T> | Promise<HttpResponse<T>>;

type ResponseInterceptorErrorFn = (error: unknown) => never | Promise<never>;

export class HttpClientError extends Error {
  response?: {
    status: number;
    statusText: string;
    data: unknown;
    headers: Record<string, string>;
  };
  config?: {
    url?: string;
    method?: string;
    headers?: Record<string, string | undefined>;
    timeout?: number;
  };
  code?: string;

  constructor(message: string) {
    super(message);
    this.name = "HttpClientError";
  }
}

export class HttpClient {
  defaults: {
    headers: Record<string, string | undefined>;
    timeout: number;
    baseURL: string;
  };

  private baseURL: string;
  private readonly refreshSession?: () => Promise<unknown>;
  private requestInterceptors: RequestInterceptorFn[] = [];
  private responseSuccessInterceptors: ResponseInterceptorSuccessFn[] = [];
  private responseErrorInterceptors: ResponseInterceptorErrorFn[] = [];

  readonly interceptors = {
    request: {
      use: (fn: RequestInterceptorFn): void => {
        this.requestInterceptors.push(fn);
      },
    },
    response: {
      use: (
        successFn: ResponseInterceptorSuccessFn,
        errorFn?: ResponseInterceptorErrorFn,
      ): void => {
        this.responseSuccessInterceptors.push(successFn);
        if (errorFn) {
          this.responseErrorInterceptors.push(errorFn);
        }
      },
    },
  };

  constructor(options: {
    baseURL?: string;
    refreshSession?: () => Promise<unknown>;
    timeout?: number;
    headers?: Record<string, string>;
    withCredentials?: boolean;
  }) {
    this.baseURL = options.baseURL ?? "";
    this.refreshSession = options.refreshSession;
    this.defaults = {
      headers: { ...(options.headers ?? {}) },
      timeout: options.timeout ?? 30000,
      baseURL: this.baseURL,
    };
  }

  async get<T = unknown>(
    url: string,
    config?: {
      headers?: Record<string, string | undefined>;
      withCredentials?: boolean;
      timeout?: number;
      params?: Record<string, string | undefined>;
    },
  ): Promise<HttpResponse<T>> {
    return this.request<T>("GET", url, undefined, config);
  }

  async post<T = unknown>(
    url: string,
    body?: unknown,
    config?: {
      headers?: Record<string, string | undefined>;
      withCredentials?: boolean;
      timeout?: number;
      params?: Record<string, string | undefined>;
    },
  ): Promise<HttpResponse<T>> {
    return this.request<T>("POST", url, body, config);
  }

  private async parseBody(response: Response): Promise<unknown> {
    const contentType = response.headers.get("content-type") ?? "";
    const body = await response.text();
    if (contentType.includes("application/json")) {
      try {
        return JSON.parse(body);
      } catch {
        if (!response.ok) return body;
        throw new Error("Invalid JSON response from N Lobby.");
      }
    }
    return body;
  }

  private extractHeaders(response: Response): Record<string, string> {
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie") headers[key] = value;
    });
    return headers;
  }

  private async runErrorInterceptors(error: HttpClientError): Promise<void> {
    for (const interceptor of this.responseErrorInterceptors) {
      await interceptor(error);
    }
  }

  private async request<T>(
    method: string,
    url: string,
    body?: unknown,
    config?: {
      headers?: Record<string, string | undefined>;
      withCredentials?: boolean;
      timeout?: number;
      params?: Record<string, string | undefined>;
    },
    retried = false,
  ): Promise<HttpResponse<T>> {
    let fullUrl = url.startsWith("http") ? url : `${this.baseURL}${url}`;
    if (config?.params && Object.keys(config.params).length > 0) {
      const filteredParams: Record<string, string> = {};
      for (const [k, v] of Object.entries(config.params)) {
        if (v !== undefined) filteredParams[k] = v;
      }
      const qs = new URLSearchParams(filteredParams).toString();
      fullUrl += (fullUrl.includes("?") ? "&" : "?") + qs;
    }

    const mergedHeaders: Record<string, string | undefined> = {
      ...this.defaults.headers,
      ...(config?.headers ?? {}),
    };

    let reqConfig: HttpRequestConfig = {
      url: fullUrl,
      method,
      headers: mergedHeaders,
      timeout: config?.timeout ?? this.defaults.timeout,
    };

    for (const interceptor of this.requestInterceptors) {
      reqConfig = await interceptor(reqConfig);
    }

    const fetchHeaders: Record<string, string> = {};
    for (const [key, val] of Object.entries(reqConfig.headers)) {
      if (val !== undefined) {
        fetchHeaders[key] = val;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), reqConfig.timeout);

    let fetchResponse: Response;
    let data: unknown;
    try {
      const init: RequestInit = {
        method: reqConfig.method,
        headers: fetchHeaders,
        signal: controller.signal as RequestInit["signal"],
      };

      if (body !== undefined) {
        init.body = typeof body === "string" ? body : JSON.stringify(body);
      }

      fetchResponse = await fetch(reqConfig.url, init);
      data = await this.parseBody(fetchResponse);
      clearTimeout(timer);
    } catch (error) {
      clearTimeout(timer);

      const networkErr = new HttpClientError(
        error instanceof Error ? error.message : "Network error",
      );
      networkErr.config = {
        url: reqConfig.url,
        method: reqConfig.method,
        timeout: reqConfig.timeout,
      };

      if (error instanceof Error) {
        if (error.name === "AbortError" || controller.signal.aborted) {
          networkErr.code = "ETIMEDOUT";
          networkErr.message = `timeout of ${reqConfig.timeout}ms exceeded`;
        } else if (error.message.includes("ECONNREFUSED")) {
          networkErr.code = "ECONNREFUSED";
        } else if (error.message.includes("ENOTFOUND")) {
          networkErr.code = "ENOTFOUND";
        }
      }

      await this.runErrorInterceptors(networkErr);
      throw networkErr;
    }

    const responseHeaders = this.extractHeaders(fetchResponse);

    // Retry a safe read once. A mutation must never be replayed automatically.
    if (
      fetchResponse.status === 401 &&
      method === "GET" &&
      !retried &&
      this.refreshSession
    ) {
      await this.refreshSession();
      return this.request<T>(method, url, body, config, true);
    }
    if (!fetchResponse.ok) {
      const err = new HttpClientError(
        `Request failed with status code ${fetchResponse.status}`,
      );
      err.response = {
        status: fetchResponse.status,
        statusText: fetchResponse.statusText,
        data,
        headers: responseHeaders,
      };
      err.config = {
        url: reqConfig.url,
        method: reqConfig.method,
        timeout: reqConfig.timeout,
      };

      await this.runErrorInterceptors(err);
      throw err;
    }

    const httpResponse: HttpResponse<T> = {
      finalPath: fetchResponse.url
        ? new URL(fetchResponse.url).pathname
        : undefined,
      data: data as T,
      status: fetchResponse.status,
      statusText: fetchResponse.statusText,
      headers: responseHeaders,
    };

    let result: HttpResponse<unknown> = httpResponse;
    for (const interceptor of this.responseSuccessInterceptors) {
      result = await interceptor(result);
    }

    return result as HttpResponse<T>;
  }
}
