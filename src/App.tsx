import { useState, useEffect } from 'react';
import { useAppStore } from './store/useAppStore';
import { TaskManager, ApprovalDialog } from './components/TaskManager';
import { MemoryKnowledge } from './components/MemoryKnowledge';
import { CommandCenter } from './components/CommandCenter';
import { LearningCenter } from './components/LearningCenter';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { AgentStudio } from './components/AgentStudio';
import { SettingsPermissions } from './components/SettingsPermissions';
import './index.css';

/* ============================================================
   Страница: Personal Chat (встроена в App)
   ============================================================ */

function MessageBubble({ message }: { message: any }) {
  const isUser = message.role === 'user';
  const parts = message.parts ? JSON.parse(message.parts) : [];

  const textParts = parts.filter((p: any) => p.type === 'text');
  const toolParts = parts.filter((p: any) => p.type === 'tool_call' || p.type === 'toolCall');

  return (
    <div className={`message ${message.role}`}>
      {isUser ? (
        <>
          <div className="message-content">{message.content}</div>
          <div className="message-time">{new Date(message.created_at).toLocaleTimeString('ru-RU')}</div>
        </>
      ) : (
        <>
          {textParts.map((p: any, i: number) => (
            <div key={`text_${i}`} className="message-content">
              {p.text || ''}
            </div>
          ))}
          {toolParts.map((p: any, i: number) => (
            <div key={`tool_${i}`} className="tool-call">
              <div className="tool-call-header">
                <span className="tool-icon">🔧</span>
                <span className="tool-name">{p.name || p.function?.name || 'неизвестный инструмент'}</span>
                <span className="tool-status">выполняется</span>
              </div>
              <div className="tool-call-args">
                {typeof p.arguments === 'string' ? p.arguments : JSON.stringify(p.arguments, null, 2)}
              </div>
            </div>
          ))}
          {!textParts.length && !toolParts.length && message.content && (
            <div className="message-content">{message.content}</div>
          )}
          <div className="message-time">{new Date(message.created_at).toLocaleTimeString('ru-RU')}</div>
        </>
      )}
    </div>
  );
}

function PersonalChat() {
  const {
    agents,
    selectedAgentId,
    selectAgent,
    sessions,
    activeSessionId,
    setActiveSession,
    messages,
    messagesLoading,
    isStreaming,
    sendMessageStream,
    loadMessages,
    createSession,
    abortCurrentStream,
    connectionState,
  } = useAppStore((s) => ({
    agents: s.agents,
    selectedAgentId: s.selectedAgentId,
    selectAgent: s.selectAgent,
    sessions: s.sessions,
    activeSessionId: s.activeSessionId,
    setActiveSession: s.setActiveSession,
    messages: s.messages,
    messagesLoading: s.messagesLoading,
    isStreaming: s.isStreaming,
    sendMessageStream: s.sendMessageStream,
    loadMessages: s.loadMessages,
    createSession: s.createSession,
    abortCurrentStream: s.abortCurrentStream,
    connectionState: s.connectionState,
  }));

  const [inputText, setInputText] = useState('');
  const [newSessionTitle, setNewSessionTitle] = useState('');

  const selectedAgent = agents.find((a: any) => a.id === selectedAgentId);
  const activeSession = sessions.find((s: any) => s.id === activeSessionId);

  useEffect(() => {
    if (activeSessionId) {
      loadMessages(activeSessionId);
    }
  }, [activeSessionId, loadMessages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !activeSessionId) return;

    const userMsg: any = {
      id: `msg_user_${Date.now()}`,
      sessionId: activeSessionId,
      role: 'user' as const,
      content: inputText,
      created_at: new Date().toISOString(),
    };
    useAppStore.setState((s: any) => ({ messages: [...s.messages, userMsg] }));
    setInputText('');

    try {
      sendMessageStream(
        activeSessionId,
        inputText,
        (chunk: any) => {
          if (chunk.type === 'text' && chunk.content) {
            useAppStore.setState((s: any) => {
              const last = s.messages[s.messages.length - 1];
              if (last && last.id === `streaming_${activeSessionId}`) {
                last.content += chunk.content;
              } else {
                s.messages.push({
                  id: `streaming_${activeSessionId}`,
                  sessionId: activeSessionId,
                  role: 'assistant',
                  content: chunk.content,
                  created_at: new Date().toISOString(),
                });
              }
              return { messages: [...s.messages] };
            });
          } else if (chunk.type === 'tool_call') {
            useAppStore.setState((s: any) => {
              s.messages.push({
                id: `tool_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                sessionId: activeSessionId,
                role: 'assistant',
                content: '',
                parts: JSON.stringify([chunk.toolCall]),
                created_at: new Date().toISOString(),
              });
              return { messages: [...s.messages] };
            });
          }
        },
        () => {},
        (error) => {
          console.error('Ошибка потока:', error);
        }
      );
    } catch (error) {
      console.error('Ошибка отправки:', error);
    }
  };

  const handleCreateSession = async () => {
    if (!selectedAgent) return;
    const session = await createSession(selectedAgent.id, newSessionTitle || 'Новый чат');
    if (session) {
      setNewSessionTitle('');
    }
  };

  if (connectionState.status !== 'connected') {
    return (
      <div className="page personal-chat">
        <div className="empty-state">
          <h2>Personal Chat</h2>
          <p>Подключитесь к OpenCode серверу в Command Center для начала работы.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page personal-chat">
      <div className="chat-header">
        <h2>Personal Chat</h2>
        <div className="chat-actions">
          <select
            value={selectedAgentId || ''}
            onChange={(e) => selectAgent(e.target.value || null)}
            className="select-agent"
          >
            <option value="">Выберите агента</option>
            {agents.map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.model_provider}/{a.model_id})
              </option>
            ))}
          </select>
          {selectedAgent && (
            <div className="flex gap-2">
              <input
                type="text"
                value={newSessionTitle}
                onChange={(e) => setNewSessionTitle(e.target.value)}
                placeholder="Название сессии"
                className="input"
              />
              <button className="btn btn-primary" onClick={handleCreateSession}>
                Новая сессия
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="chat-layout">
        <aside className="chat-sidebar">
          <h3>Сессии</h3>
          <div className="session-list">
            {sessions.filter((s: any) => s.agent_id === selectedAgentId).map((s: any) => (
              <div
                key={s.id}
                className={`session-item ${s.id === activeSessionId ? 'active' : ''}`}
                onClick={() => setActiveSession(s.id)}
              >
                <div className="session-title">{s.title || 'Без названия'}</div>
                <div className="session-time">{new Date(s.updated_at).toLocaleDateString('ru-RU')}</div>
              </div>
            ))}
            {sessions.filter((s: any) => s.agent_id === selectedAgentId).length === 0 && (
              <div className="empty-state small">Нет сессий для этого агента</div>
            )}
          </div>
        </aside>

        <main className="chat-main">
          {activeSession ? (
            <>
              <div className="messages-container">
                {messages.map((m: any) => (
                  <MessageBubble key={m.id} message={m} />
                ))}
                {isStreaming && (
                  <div className="message loading">
                    Агент отвечает<span className="dot-dot-dot">...</span>
                  </div>
                )}
                {messagesLoading && <div className="message loading">Загрузка...</div>}
              </div>

              <div className="chat-input-area">
                <form onSubmit={handleSend} className="message-form">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Сообщение агенту..."
                    className="input message-input"
                    disabled={!activeSessionId || isStreaming}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary send-btn"
                    disabled={!inputText.trim() || !activeSessionId || isStreaming}
                  >
                    Отправить
                  </button>
                  {activeSessionId && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={abortCurrentStream}
                      disabled={!isStreaming}
                    >
                      Стоп
                    </button>
                  )}
                </form>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <h2>Выберите сессию</h2>
              <p>Создайте новую сессию или выберите существующую слева.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/* ============================================================
   Главный компонент App
   ============================================================ */

export default function App() {
  const { connectionState, connect } = useAppStore((s) => ({
    connectionState: s.connectionState,
    connect: s.connect,
  }));

  const [activePage, setActivePage] = useState<'command' | 'chat' | 'council' | 'tasks' | 'learning' | 'projects' | 'agents' | 'memory' | 'settings'>('command');

  const pages: { id: string; label: string; icon: string }[] = [
    { id: 'command', label: 'Command Center', icon: '🎛️' },
    { id: 'chat', label: 'Personal Chat', icon: '💬' },
    { id: 'council', label: 'AI Council', icon: '👥' },
    { id: 'tasks', label: 'Task Manager', icon: '📋' },
    { id: 'learning', label: 'Learning Center', icon: '📚' },
    { id: 'projects', label: 'Project Workspace', icon: '📁' },
    { id: 'agents', label: 'Agent Studio', icon: '🤖' },
    { id: 'memory', label: 'Memory & Knowledge', icon: '🧠' },
    { id: 'settings', label: 'Settings & Permissions', icon: '⚙️' },
  ];

  return (
    <div className="app">
      <header className="top-bar">
        <div className="app-title">AI Learning Coordinator</div>
        <div className="status-group">
          <span className={`status-indicator ${connectionState.status === 'connected' ? 'ok' : connectionState.status === 'connecting' ? 'connecting' : 'error'}`}></span>
          <span className="status-text">
            {connectionState.status === 'connected'
              ? `OpenCode подключён${connectionState.version ? ` (v${connectionState.version})` : ''}`
              : connectionState.status === 'connecting'
                ? 'Подключение...'
                : 'Не подключён'}
          </span>
          {connectionState.status !== 'connected' && (
            <button className="btn btn-sm btn-primary" onClick={connect}>
              Подключиться
            </button>
          )}
        </div>
      </header>

      <div className="main-layout">
        <aside className="left-panel">
          <nav className="navigation">
            <h3>Навигация</h3>
            <ul>
              {pages.map((p) => (
                <li
                  key={p.id}
                  className={activePage === p.id ? 'active' : ''}
                  onClick={() => setActivePage(p.id as any)}
                >
                  {p.icon} {p.label}
                </li>
              ))}
            </ul>
          </nav>
          <div className="divider"></div>
          <div className="agent-list">
            <h3>Агенты OpenCode</h3>
            {useAppStore.getState().agents.map((a: any) => (
              <div
                key={a.id}
                className={`agent-list-item ${a.id === useAppStore.getState().selectedAgentId ? 'active' : ''}`}
                onClick={() => {
                  useAppStore.getState().selectAgent(a.id);
                  setActivePage('chat');
                }}
              >
                <div className="agent-name">{a.name}</div>
                <div className="agent-meta">
                  {a.model_provider}/{a.model_id} • {a.status || 'unknown'}
                </div>
              </div>
            ))}
            {useAppStore.getState().agents.length === 0 && (
              <div className="agent-list-item empty">Нет агентов</div>
            )}
          </div>
        </aside>

        <main className="center-panel">
          {activePage === 'command' && <CommandCenter />}
          {activePage === 'chat' && <PersonalChat />}
          {activePage === 'council' && <div className="page"><div className="empty-state"><h2>AI Council</h2><p>В разработке - используйте Task Manager для координации агентов.</p></div></div>}
          {activePage === 'tasks' && <TaskManager />}
          {activePage === 'learning' && <LearningCenter />}
          {activePage === 'projects' && <ProjectWorkspace />}
          {activePage === 'agents' && <AgentStudio />}
          {activePage === 'memory' && <MemoryKnowledge />}
          {activePage === 'settings' && <SettingsPermissions />}
        </main>

        <aside className="right-panel">
          <div className="agent-card">
            <h3>Карточка агента</h3>
            {useAppStore.getState().selectedAgentId ? (
              <>
                {(() => {
                  const a = useAppStore.getState().agents.find((x: any) => x.id === useAppStore.getState().selectedAgentId);
                  if (!a) return <p>Агент не найден</p>;
                  return (
                    <>
                      <div className="agent-detail">
                        <strong>Имя:</strong> {a.name}
                      </div>
                      <div className="agent-detail">
                        <strong>Модель:</strong> {a.model_provider}/{a.model_id}
                      </div>
                      <div className="agent-detail">
                        <strong>Статус:</strong> {a.status || 'unknown'}
                      </div>
                    </>
                  );
                })()}
              </>
            ) : (
              <p>Выберите агента из списка слева.</p>
            )}
          </div>
        </aside>
      </div>

      <footer className="bottom-panel">
        <div className="event-stream">
          <h3>Поток событий</h3>
          <div className="events-list">
            {useAppStore.getState().events.slice(-5).map((e: any) => (
              <div key={e.id} className="event-item">
                <span className="event-type">{e.type}</span>
                <span className="event-time">{new Date(e.timestamp).toLocaleTimeString('ru-RU')}</span>
              </div>
            ))}
            {useAppStore.getState().events.length === 0 && (
              <div className="empty-state small">Нет событий</div>
            )}
          </div>
        </div>
      </footer>

      {useAppStore.getState().coordinatorApprovals.some((a: any) => a.status === 'pending') && (
        <ApprovalDialog
          approval={useAppStore.getState().coordinatorApprovals.find((a: any) => a.status === 'pending')!}
          onRespond={(response) => {
            useAppStore.getState().respondToCoordinatorApproval(useAppStore.getState().coordinatorApprovals.find((a: any) => a.status === 'pending')!.id, response as any);
          }}
          onClose={() => {}}
        />
      )}
    </div>
  );
}
