/**
 * HTTP клиент для взаимодействия с OpenCode Server.
 * Работает через fetch API, не требует импорта @opencode-ai/sdk в браузерной среде.
 * Типы определены локально для совместимости с Tauri вебвью.
 */

/* ============================================================
   Локальные типы (совместимые с OpenCode API)
   ============================================================ */

export interface OpenCodeAgent {
  id: string;
  name: string;
  description?: string;
  model_provider: string;
  model_id: string;
  status?: string;
  [key: string]: any;
}

export interface OpenCodeSession {
  id: string;
  title?: string;
  agent?: string;
  type?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
  [key: string]: any;
}

export interface OpenCodeMessagePart {
  type: string;
  text?: string;
  name?: string;
  arguments?: any;
  [key: string]: any;
}

export interface OpenCodeMessage {
  id?: string;
  role: string;
  parts: OpenCodeMessagePart[];
  [key: string]: any;
}

export interface OpenCodeHealth {
  healthy: boolean;
  version?: string;
  [key: string]: any;
}

export type OpenCodeConnectionState =
  | { status: 'disconnected' }
  | { status: 'connecting' }
  | { status: 'connected'; version?: string; baseUrl: string }
  | { status: 'error'; message: string };

const DEFAULT_BASE_URL = 'http://127.0.0.1:4096';
let abortControllers: Map<string, AbortController> = new Map();
let connectionState: OpenCodeConnectionState = { status: 'disconnected' };
let connectionListeners: Array<(state: OpenCodeConnectionState) => void> = [];

export function onConnectionStateChange(
  listener: (state: OpenCodeConnectionState) => void
) {
  connectionListeners.push(listener);
  return () => {
    connectionListeners = connectionListeners.filter((l) => l !== listener);
  };
}

function setState(state: OpenCodeConnectionState) {
  connectionState = state;
  connectionListeners.forEach((l) => l(state));
}

export function getConnectionState(): OpenCodeConnectionState {
  return connectionState;
}

/**
 * Выполняет HTTP запрос к OpenCode серверу с базовой аутентификацией.
 */
async function opencodeFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = `${DEFAULT_BASE_URL}${path}`;
  const headers = new Headers({
    'Content-Type': 'application/json',
    ...options.headers,
  } as Record<string, string>);

  const password = (typeof process !== 'undefined' && process.env
    ? process.env.OPENCODE_SERVER_PASSWORD
    : undefined) as string | undefined;
  if (password) {
    const auth = Buffer.from(`opencode:${password}`).toString('base64');
    headers.set('Authorization', `Basic ${auth}`);
  }

  return fetch(url, { ...options, headers });
}

/**
 * Подключение к OpenCode серверу с проверкой доступности.
 */
export async function connectToOpenCode(): Promise<OpenCodeConnectionState> {
  setState({ status: 'connecting' });

  try {
    const response = await opencodeFetch('/global/health', {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data: OpenCodeHealth = await response.json();
    setState({
      status: 'connected',
      version: data.version,
      baseUrl: DEFAULT_BASE_URL,
    });
    return connectionState;
  } catch (error) {
    const message =
      error instanceof Error
        ? `Не удалось подключиться к OpenCode: ${error.message}`
        : 'Неизвестная ошибка подключения';
    setState({ status: 'error', message });
    return connectionState;
  }
}

/**
 * Получить список всех доступных агентов OpenCode.
 */
export async function listAgents(): Promise<OpenCodeAgent[]> {
  const response = await opencodeFetch('/agent', { method: 'GET' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as OpenCodeAgent[];
}

/**
 * Получить список всех сессий.
 */
export async function listSessions(): Promise<OpenCodeSession[]> {
  const response = await opencodeFetch('/session', { method: 'GET' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as OpenCodeSession[];
}

/**
 * Создать новую сессию для указанного агента.
 */
export async function createSession(
  agentId: string,
  title: string
): Promise<OpenCodeSession> {
  const response = await opencodeFetch('/session', {
    method: 'POST',
    body: JSON.stringify({ title, agent: agentId }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as OpenCodeSession;
}

/**
 * Получить сообщения сессии.
 */
export async function getSessionMessages(
  sessionId: string
): Promise<Array<{ info: OpenCodeMessage; parts: OpenCodeMessagePart[] }>> {
  const response = await opencodeFetch(
    `/session/${sessionId}/message`,
    { method: 'GET' }
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as Array<{
    info: OpenCodeMessage;
    parts: OpenCodeMessagePart[];
  }>;
}

/**
 * Отправить сообщение в сессию и получить ответ (непотоковый).
 */
export async function sendMessage(
  sessionId: string,
  parts: Array<{ type: string; text?: string }>,
  options?: {
    model?: { providerID: string; modelID: string };
    agentId?: string;
  }
): Promise<{ info: OpenCodeMessage; parts: OpenCodeMessagePart[] }> {
  const body: any = { parts };
  if (options?.model) body.model = options.model;
  if (options?.agentId) body.agent = options.agentId;

  const response = await opencodeFetch(
    `/session/${sessionId}/message`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as {
    info: OpenCodeMessage;
    parts: OpenCodeMessagePart[];
  };
}

/**
 * Отправить сообщение асинхронно (без ожидания ответа, возвращает 204).
 */
export async function sendMessageAsync(
  sessionId: string,
  parts: Array<{ type: string; text?: string }>,
  options?: {
    model?: { providerID: string; modelID: string };
    agentId?: string;
  }
): Promise<void> {
  const body: any = { parts };
  if (options?.model) body.model = options.model;
  if (options?.agentId) body.agent = options.agentId;

  const response = await opencodeFetch(
    `/session/${sessionId}/prompt_async`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  if (!response.ok && response.status !== 204) {
    throw new Error(`HTTP ${response.status}`);
  }
}

/**
 * Прервать выполнение сессии.
 */
export async function abortSession(sessionId: string): Promise<boolean> {
  const response = await opencodeFetch(
    `/session/${sessionId}/abort`,
    { method: 'POST' }
  );
  if (!response.ok) return false;
  return (await response.json()) as boolean;
}

/**
 * Ответить на запрос разрешения OpenCode.
 * permissionID — ID запроса разрешения, response — 'once' | 'always' | 'reject'.
 */
export async function respondToPermission(
  permissionID: string,
  response: 'once' | 'always' | 'reject'
): Promise<boolean> {
  const resp = await opencodeFetch(
    `/session/${permissionID}/permissions/${permissionID}`,
    {
      method: 'POST',
      body: JSON.stringify({ response }),
    }
  );
  if (!resp.ok) return false;
  return (await resp.json()) as boolean;
}

/**
 * Получить список провайдеров и моделей.
 */
export async function listProviders() {
  const response = await opencodeFetch('/config/providers', {
    method: 'GET',
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json();
}

/**
 * Подписаться на поток событий SSE от сервера OpenCode.
 */
export async function* subscribeToEvents(): AsyncGenerator<any> {
  const password = (typeof process !== 'undefined' && process.env
    ? process.env.OPENCODE_SERVER_PASSWORD
    : undefined) as string | undefined;
  const esHeaders: Record<string, string> = {};
  if (password) {
    const auth = Buffer.from(`opencode:${password}`).toString('base64');
    esHeaders['Authorization'] = `Basic ${auth}`;
  }

  const eventSourceUrl = `${DEFAULT_BASE_URL}/global/event`;
  const eventSource = new EventSource(eventSourceUrl as any);

  try {
    for await (const event of eventSource as any) {
      yield event;
    }
  } finally {
    eventSource.close();
  }
}

/**
 * Потоковая передача сообщения в сессию через SSE.
 */
export function streamMessage(
  sessionId: string,
  parts: Array<{ type: string; text?: string }>,
  options?: {
    model?: { providerID: string; modelID: string };
    agentId?: string;
    onChunk?: (chunk: {
      type: string;
      content?: string;
      toolCall?: any;
    }) => void;
    onComplete?: (result: {
      info: OpenCodeMessage;
      parts: OpenCodeMessagePart[];
    }) => void;
    onError?: (error: Error) => void;
  }
): AbortController {
  const controller = new AbortController();
  abortControllers.set(sessionId, controller);

  const body: any = { parts };
  if (options?.model) body.model = options.model;
  if (options?.agentId) body.agent = options.agentId;

  const password = (typeof process !== 'undefined' && process.env
    ? process.env.OPENCODE_SERVER_PASSWORD
    : undefined) as string | undefined;
  const headers = new Headers({ 'Content-Type': 'application/json' } as Record<string, string>);
  if (password) {
    const auth = Buffer.from(`opencode:${password}`).toString('base64');
    headers.set('Authorization', `Basic ${auth}`);
  }

  // Запускаем выполнение асинхронно
  fetch(`${DEFAULT_BASE_URL}/session/${sessionId}/message`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok && response.status !== 202) {
        throw new Error(`HTTP ${response.status}`);
      }
    })
    .catch((_err) => {
      options?.onError?.(new Error('Fetch error'));
    });

  // Подключаемся к глобальному SSE потоку для получения событий сессии
  const eventSourceUrl = `${DEFAULT_BASE_URL}/global/event`;
  const eventSource = new EventSource(eventSourceUrl as any);

  eventSource.onmessage = (event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data) as any;
      if (data.sessionID === sessionId || data.session_id === sessionId) {
        if (data.type === 'session.message.received' || data.type === 'message.received') {
          const message = data.message || data.payload;
          if (message?.parts) {
            for (const part of message.parts) {
              if (part.type === 'text' && part.text) {
                options?.onChunk?.({
                  type: 'text',
                  content: part.text,
                });
              } else if (part.type === 'tool_call' || part.type === 'toolCall') {
                options?.onChunk?.({
                  type: 'tool_call',
                  toolCall: part,
                });
              }
            }
          }
        }
      }
    } catch {
      // Игнорируем ошибки парсинга
    }
  };

  eventSource.onerror = () => {
    eventSource.close();
    abortControllers.delete(sessionId);
    options?.onError?.(new Error('SSE connection error'));
  };

  const timeout = setTimeout(() => {
    eventSource.close();
    abortControllers.delete(sessionId);
  }, 300000);

  controller.signal.addEventListener('abort', () => {
    eventSource.close();
    clearTimeout(timeout);
    abortControllers.delete(sessionId);
  });

  return controller;
}

/**
 * Прервать потоковую передачу для сессии.
 */
export function abortStream(sessionId: string): void {
  const controller = abortControllers.get(sessionId);
  if (controller) {
    controller.abort();
    abortControllers.delete(sessionId);
  }
}
