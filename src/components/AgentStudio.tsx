import { useState } from 'react';
import { useAppStore } from '../store/useAppStore';

/* ============================================================
   Страница: Agent Studio
   ============================================================ */

export function AgentStudio() {
  const { agents, loadAgents } = useAppStore((s) => ({
    agents: s.agents,
    loadAgents: s.loadAgents,
  }));
  const [refreshing, setRefreshing] = useState(false);

  return (
    <div className="page agent-studio">
      <div className="page-header">
        <h1>Agent Studio</h1>
        <p>Настройка агентов и их ролей</p>
      </div>

      <div className="studio-header">
        <h3>Агенты ({agents.length})</h3>
        <button
          className="btn btn-primary"
          onClick={async () => {
            setRefreshing(true);
            await loadAgents();
            setRefreshing(false);
          }}
          disabled={refreshing}
        >
          {refreshing ? 'Обновление...' : 'Обновить список'}
        </button>
      </div>

      <div className="agents-grid">
        {agents.length === 0 && (
          <div className="empty-state small">
            Агенты не найдены. Подключитесь к OpenCode серверу.
          </div>
        )}
        {agents.map((agent: any) => (
          <div key={agent.id} className="agent-card-studio">
            <div className="agent-card-header">
              <div className="agent-info">
                <h4>{agent.name}</h4>
                <span className={`agent-status ${agent.status || 'online'}`}>{agent.status || 'online'}</span>
              </div>
              <div className="agent-model">
                {agent.model_provider}/{agent.model_id}
              </div>
            </div>
            <div className="agent-card-body">
              <p className="agent-description">
                {agent.description || 'Агент OpenCode без описания'}
              </p>
              <div className="agent-tools">
                <strong>Инструменты:</strong>
                <span className="tool-tag">read</span>
                <span className="tool-tag">edit</span>
                <span className="tool-tag">shell</span>
              </div>
              <div className="agent-card-actions">
                <button className="btn btn-secondary btn-sm">Настроить</button>
                <button className="btn btn-secondary btn-sm">Чат с агентом</button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="studio-info">
        <h3>Доступные роли агентов</h3>
        <div className="roles-list">
          <div className="role-item">
            <strong>Coordinator</strong> — главный координатор и распределитель задач
          </div>
          <div className="role-item">
            <strong>Architect</strong> — архитектура, техническое проектирование
          </div>
          <div className="role-item">
            <strong>Teacher</strong> — объяснение материала, уроки
          </div>
          <div className="role-item">
            <strong>Researcher</strong> — исследования и сбор информации
          </div>
          <div className="role-item">
            <strong>Developer</strong> — разработка и изменение кода
          </div>
          <div className="role-item">
            <strong>Reviewer</strong> — проверка результатов
          </div>
          <div className="role-item">
            <strong>Mentor</strong> — контроль обучения и рекомендации
          </div>
        </div>
      </div>
    </div>
  );
}
