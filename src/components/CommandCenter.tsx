import { useState, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import { AgentGraph } from './AgentGraph';

/* ============================================================
   Страница: Command Center (улучшенная)
   ============================================================ */

export function CommandCenter() {
  const {
    connectionState,
    agents,
    sessions,
    tasks,
    events,
    addEvent,
    connect,
    connectError,
  } = useAppStore((s) => ({
    connectionState: s.connectionState,
    agents: s.agents,
    sessions: s.sessions,
    tasks: s.tasks,
    events: s.events,
    addEvent: s.addEvent,
    connect: s.connect,
    connectError: s.connectError,
  }));

  const [autoRefresh, setAutoRefresh] = useState(false);

  useEffect(() => {
    if (connectionState.status === 'disconnected') {
      addEvent({
        type: 'system.info',
        source: 'ui',
        payload: { message: 'OpenCode сервер не подключён' },
      });
    }
  }, [connectionState.status, addEvent]);

  // Автообновление событий
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      addEvent({
        type: 'system.heartbeat',
        source: 'ui',
        payload: { timestamp: new Date().toISOString() },
      });
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, addEvent]);

  return (
    <div className="page command-center">
      <div className="page-header">
        <h1>Command Center</h1>
        <p>Центр управления AI-командой</p>
      </div>

      <div className="grid stats-grid">
        <div className="stat-card status-ok">
          <div className="stat-icon">🤖</div>
          <div className="stat-value">{agents.length}</div>
          <div className="stat-title">Агентов</div>
        </div>
        <div className={`stat-card status-${connectionState.status === 'connected' ? 'ok' : 'error'}`}>
          <div className="stat-icon">💬</div>
          <div className="stat-value">{sessions.length}</div>
          <div className="stat-title">Сессий</div>
        </div>
        <div className="stat-card status-ok">
          <div className="stat-icon">📋</div>
          <div className="stat-value">{tasks.length}</div>
          <div className="stat-title">Задач</div>
        </div>
        <div className="stat-card status-ok">
          <div className="stat-icon">📡</div>
          <div className="stat-value">{events.length}</div>
          <div className="stat-title">Событий</div>
        </div>
      </div>

      <div className="grid command-grid">
        <div className="command-panel">
          <h2>Статус подключения</h2>
          {connectionState.status === 'connected' ? (
            <div className="status-ok">
              <span className="indicator ok"></span>
              OpenCode подключён{connectionState.version ? ` (v${connectionState.version})` : ''}
            </div>
          ) : connectionState.status === 'connecting' ? (
            <div className="status-connecting">
              <span className="indicator connecting"></span>
              Подключение к OpenCode...
            </div>
          ) : connectionState.status === 'error' ? (
            <div className="status-error">
              <span className="indicator error"></span>
              Ошибка: {connectionState.message}
              {connectError && <p className="error-detail">{connectError}</p>}
              <button className="btn btn-primary" onClick={connect}>
                Повторить подключение
              </button>
            </div>
          ) : (
            <div className="status-disconnected">
              <span className="indicator error"></span>
              OpenCode не подключён
              <button className="btn btn-primary" onClick={connect}>
                Подключиться
              </button>
            </div>
          )}
        </div>

        <div className="command-panel">
          <h2>Граф агентов</h2>
          <AgentGraph />
        </div>
      </div>

      <div className="grid command-grid">
        <div className="command-panel">
          <h2>Недавние события</h2>
          <div className="events-list">
            {events.slice(0, 10).map((e) => (
              <div key={e.id} className="event-item">
                <div className="event-meta">
                  <span className="event-type">{e.type}</span>
                  <span className="event-time">{new Date(e.timestamp).toLocaleTimeString('ru-RU')}</span>
                </div>
                <div className="event-source">{e.source}</div>
              </div>
            ))}
            {events.length === 0 && (
              <div className="empty-state">Событий пока нет</div>
            )}
          </div>
        </div>

        <div className="command-panel">
          <h2>Быстрые действия</h2>
          <div className="quick-actions">
            <button
              className="btn btn-primary quick-action-btn"
              onClick={() => {
                // Переход к Personal Chat
              }}
            >
              💬 Личный чат с агентом
            </button>
            <button
              className="btn btn-primary quick-action-btn"
              onClick={() => {
                // Переход к AI Council
              }}
            >
              👥 AI Council
            </button>
            <button
              className="btn btn-primary quick-action-btn"
              onClick={() => {
                // Переход к Task Manager
              }}
            >
              📋 Task Manager
            </button>
            <label className="quick-action-label">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={() => setAutoRefresh(!autoRefresh)}
              />
              Автообновление событий (30 сек)
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
