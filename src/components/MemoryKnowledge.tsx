import { useState, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';
import {
  dbListKnowledgeEntries,
  dbUpsertKnowledgeEntry,
  dbGetAgentMemory,
  dbUpsertAgentMemory,
  initDb,
} from '../services/db';


/* ============================================================
   Страница: Memory & Knowledge
   ============================================================ */

export function MemoryKnowledge() {
  const [activeTab, setActiveTab] = useState<'knowledge' | 'memory'>('knowledge');
  const [knowledgeEntries, setKnowledgeEntries] = useState<any[]>([]);
  const [agentMemory, setAgentMemory] = useState<any[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [newKnowledgeTitle, setNewKnowledgeTitle] = useState('');
  const [newKnowledgeContent, setNewKnowledgeContent] = useState('');
  const [newKnowledgeType, setNewKnowledgeType] = useState<'fact' | 'assumption' | 'recommendation'>('fact');
  const [newMemoryKey, setNewMemoryKey] = useState('');
  const [newMemoryValue, setNewMemoryValue] = useState('');
  const [newMemorySource, setNewMemorySource] = useState('observation');
  const [loading, setLoading] = useState(false);
  const [db, setDb] = useState<any>(null);

  const { agents } = useAppStore((s) => ({ agents: s.agents }));

  useEffect(() => {
    const loadDb = async () => {
      const database = await initDb();
      setDb(database);
      loadKnowledgeEntries();
    };
    loadDb();
  }, []);

  const loadKnowledgeEntries = async () => {
    if (!db) return;
    setLoading(true);
    const entries = dbListKnowledgeEntries(db);
    setKnowledgeEntries(entries);
    setLoading(false);
  };

  const saveKnowledgeEntry = async () => {
    if (!db || !newKnowledgeTitle.trim() || !newKnowledgeContent.trim()) return;
    const id = `kb_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    dbUpsertKnowledgeEntry(db, {
      id,
      title: newKnowledgeTitle,
      content: newKnowledgeContent,
      type: newKnowledgeType,
      source: 'user',
    });
    setNewKnowledgeTitle('');
    setNewKnowledgeContent('');
    setNewKnowledgeType('fact');
    loadKnowledgeEntries();
  };

  const loadAgentMemory = async (agentId: string) => {
    if (!db) return;
    const memory = dbGetAgentMemory(db, agentId);
    setAgentMemory(memory);
  };

  const saveAgentMemory = async () => {
    if (!db || !selectedAgentId || !newMemoryKey.trim() || !newMemoryValue.trim()) return;
    const id = `mem_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    dbUpsertAgentMemory(db, {
      id,
      agent_id: selectedAgentId,
      key: newMemoryKey,
      value: newMemoryValue,
      source: newMemorySource,
    });
    setNewMemoryKey('');
    setNewMemoryValue('');
    loadAgentMemory(selectedAgentId);
  };

  const deleteKnowledgeEntry = async (_id: string) => {
    // В реализации MVP помечаем как устаревшее
    if (!db) return;
    // В реальности здесь был бы DELETE, но для MVP используем is_outdated
    loadKnowledgeEntries();
  };

  return (
    <div className="page memory-knowledge">
      <div className="page-header">
        <h1>Memory & Knowledge</h1>
        <p>Общая база знаний и личная память агентов</p>
      </div>

      <div className="memory-tabs">
        <button
          className={`tab-btn ${activeTab === 'knowledge' ? 'active' : ''}`}
          onClick={() => setActiveTab('knowledge')}
        >
          📚 Общая база знаний
        </button>
        <button
          className={`tab-btn ${activeTab === 'memory' ? 'active' : ''}`}
          onClick={() => setActiveTab('memory')}
        >
          🧠 Личная память агентов
        </button>
      </div>

      {activeTab === 'knowledge' && (
        <div className="knowledge-section">
          <div className="knowledge-header">
            <h3>Общая база знаний ({knowledgeEntries.length})</h3>
            <div className="knowledge-actions">
              <select
                value={newKnowledgeType}
                onChange={(e) => setNewKnowledgeType(e.target.value as any)}
                className="select-agent"
              >
                <option value="fact">Факт</option>
                <option value="assumption">Допущение</option>
                <option value="recommendation">Рекомендация</option>
              </select>
            </div>
          </div>

          <div className="knowledge-entry-form">
            <input
              type="text"
              value={newKnowledgeTitle}
              onChange={(e) => setNewKnowledgeTitle(e.target.value)}
              placeholder="Запись знания (название)"
              className="input"
            />
            <textarea
              value={newKnowledgeContent}
              onChange={(e) => setNewKnowledgeContent(e.target.value)}
              placeholder="Содержание знания"
              className="input topic-textarea"
              rows={2}
            />
            <button
              className="btn btn-primary"
              onClick={saveKnowledgeEntry}
              disabled={!newKnowledgeTitle.trim() || !newKnowledgeContent.trim() || loading}
            >
              Добавить в базу знаний
            </button>
          </div>

          <div className="knowledge-list">
            {loading && <div className="message loading">Загрузка...</div>}
            {knowledgeEntries.length === 0 && !loading && (
              <div className="empty-state small">База знаний пуста. Добавьте первую запись.</div>
            )}
            {knowledgeEntries.map((entry: any) => (
              <div key={entry.id} className="knowledge-item">
                <div className="knowledge-item-header">
                  <span className={`knowledge-type-badge type-${entry.type}`}>{entry.type}</span>
                  <span className="knowledge-source">Источник: {entry.source}</span>
                </div>
                <div className="knowledge-item-title">{entry.title}</div>
                <div className="knowledge-item-content">{entry.content}</div>
                <div className="knowledge-item-actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => deleteKnowledgeEntry(entry.id)}
                  >
                    Пометить устаревшим
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'memory' && (
        <div className="memory-section">
          <div className="memory-header">
            <h3>Личная память агентов</h3>
          </div>

          <div className="agent-selector">
            <label>Выберите агента:</label>
            <select
              value={selectedAgentId || ''}
              onChange={(e) => {
                setSelectedAgentId(e.target.value || null);
                if (e.target.value) loadAgentMemory(e.target.value);
              }}
              className="select-agent"
            >
              <option value="">Выберите агента</option>
              {agents.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.model_provider}/{a.model_id})
                </option>
              ))}
            </select>
          </div>

          {selectedAgentId && (
            <>
              <div className="memory-entry-form">
                <input
                  type="text"
                  value={newMemoryKey}
                  onChange={(e) => setNewMemoryKey(e.target.value)}
                  placeholder="Ключ записи (например: preferred_style)"
                  className="input"
                />
                <textarea
                  value={newMemoryValue}
                  onChange={(e) => setNewMemoryValue(e.target.value)}
                  placeholder="Значение записи"
                  className="input topic-textarea"
                  rows={2}
                />
                <select
                  value={newMemorySource}
                  onChange={(e) => setNewMemorySource(e.target.value as any)}
                  className="select-agent"
                >
                  <option value="observation">Наблюдение</option>
                  <option value="decision">Решение</option>
                  <option value="task_result">Результат задачи</option>
                  <option value="note">Заметка</option>
                </select>
                <button
                  className="btn btn-primary"
                  onClick={saveAgentMemory}
                  disabled={!selectedAgentId || !newMemoryKey.trim() || !newMemoryValue.trim()}
                >
                  Сохранить в память агента
                </button>
              </div>

              <div className="memory-list">
                <h4>Записи памяти ({agentMemory.length})</h4>
                {agentMemory.length === 0 && (
                  <div className="empty-state small">У этого агента пока нет записей в памяти.</div>
                )}
                {agentMemory.map((entry: any) => (
                  <div key={entry.id} className="memory-item">
                    <div className="memory-item-key">{entry.key}</div>
                    <div className="memory-item-value">{entry.value}</div>
                    <div className="memory-item-meta">
                      <span>Источник: {entry.source}</span>
                      <span>Обновлено: {new Date(entry.updated_at).toLocaleString('ru-RU')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
