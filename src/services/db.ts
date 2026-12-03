import { appDataDir } from './app-data';
import path from 'path';
import type {
  AgentRow,
  AgentMemoryRow,
  KnowledgeEntryRow,
  SessionRow,
  MessageRow,
  TaskRow,
  EventRow,
  ApprovalRow,
} from '../types/db';

/**
 * Singleton экземпляр базы данных SQLite (sql.js).
 * В 브라узерном контексте Tauri работает в памяти с опциональной персистентностью.
 */
type SqlJsDatabase = any;

let dbInstance: SqlJsDatabase | null = null;
let dbInitPromise: Promise<SqlJsDatabase> | null = null;

/**
 * Инициализирует базу данных SQLite, применяет миграции и возвращает экземпляр Database.
 */
export async function initDb(): Promise<any> {
  if (dbInstance) return dbInstance;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    // sql.js требует WASM файл - загружаем его из npm пакета
    const SQL = await import('sql.js/dist/sql-wasm.js');
    const db = new (SQL as any).default.Database();

    // Включаем WAL и внешние ключи
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');

    applyMigrations(db);

    // Попытка загрузить существующую БД из файла (если есть)
    try {
      const fs = await import('fs');
      const dbPath = path.join(appDataDir(), 'ai-panel.db');
      if (fs.existsSync(dbPath)) {
        const data = fs.readFileSync(dbPath);
        db.load(data);
      }
    } catch {
      // Браузерная среда - нет fs, игнорируем
    }

    dbInstance = db;
    return db;
  })();

  return dbInitPromise;
}

/**
 * Применяет все миграции к базе данных.
 */
function applyMigrations(db: any) {
  // Таблица версий схемы
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>;
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  const migrations = [
    {
      version: 1,
      sql: `
        CREATE TABLE IF NOT EXISTS agents (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          system_instructions TEXT,
          model_provider TEXT NOT NULL,
          model_id TEXT NOT NULL,
          tools TEXT NOT NULL DEFAULT '[]',
          permissions TEXT NOT NULL DEFAULT '[]',
          memory_settings TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'offline',
          is_builtin INTEGER NOT NULL DEFAULT 1,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          agent_id TEXT NOT NULL,
          title TEXT,
          type TEXT NOT NULL DEFAULT 'personal',
          status TEXT NOT NULL DEFAULT 'active',
          opencode_session_id TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
          completed_at TEXT,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS conversations (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          title TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          conversation_id TEXT,
          role TEXT NOT NULL,
          agent_id TEXT,
          content TEXT,
          parts TEXT,
          tool_calls TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          initiator TEXT NOT NULL,
          assignee_id TEXT,
          project_id TEXT,
          priority TEXT NOT NULL DEFAULT 'medium',
          status TEXT NOT NULL DEFAULT 'draft',
          depends_on TEXT,
          due_at TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          completed_at TEXT,
          results TEXT,
          created_by_agent_id TEXT,
          FOREIGN KEY (assignee_id) REFERENCES agents(id) ON DELETE SET NULL,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
          FOREIGN KEY (created_by_agent_id) REFERENCES agents(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS task_dependencies (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL,
          depends_on_task_id TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
          FOREIGN KEY (depends_on_task_id) REFERENCES tasks(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS task_runs (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL,
          agent_id TEXT NOT NULL,
          session_id TEXT NOT NULL,
          status TEXT NOT NULL,
          started_at TEXT DEFAULT CURRENT_TIMESTAMP,
          finished_at TEXT,
          output TEXT,
          error TEXT,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
          FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS events (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          source TEXT NOT NULL,
          payload TEXT NOT NULL,
          timestamp TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS agent_memory (
          id TEXT PRIMARY KEY,
          agent_id TEXT NOT NULL,
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          source TEXT NOT NULL,
          project_id TEXT,
          task_id TEXT,
          session_id TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL,
          FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS knowledge_entries (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'fact',
          source TEXT NOT NULL,
          project_id TEXT,
          task_id TEXT,
          session_id TEXT,
          is_outdated INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
          FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL,
          FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS learning_plans (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          project_id TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS learning_modules (
          id TEXT PRIMARY KEY,
          plan_id TEXT NOT NULL,
          title TEXT NOT NULL,
          order_index INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (plan_id) REFERENCES learning_plans(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS learning_assignments (
          id TEXT PRIMARY KEY,
          module_id TEXT NOT NULL,
          agent_id TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          assigned_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (module_id) REFERENCES learning_modules(id) ON DELETE CASCADE,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS approvals (
          id TEXT PRIMARY KEY,
          initiator TEXT NOT NULL,
          agent_id TEXT NOT NULL,
          action TEXT NOT NULL,
          target_resource TEXT NOT NULL,
          consequences TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          requested_at TEXT DEFAULT CURRENT_TIMESTAMP,
          resolved_at TEXT,
          resolved_by TEXT,
          response TEXT,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT,
          agent_id TEXT,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
        );

        -- Индексы
        CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);
        CREATE INDEX IF NOT EXISTS idx_agent_memory_agent_id ON agent_memory(agent_id);
        CREATE INDEX IF NOT EXISTS idx_knowledge_type ON knowledge_entries(type);
        CREATE INDEX IF NOT EXISTS idx_knowledge_source ON knowledge_entries(source);
        CREATE INDEX IF NOT EXISTS idx_sessions_agent_id ON sessions(agent_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
        CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id);
        CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
        CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
        CREATE INDEX IF NOT EXISTS idx_tasks_assignee_id ON tasks(assignee_id);
        CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
        CREATE INDEX IF NOT EXISTS idx_task_deps_task_id ON task_dependencies(task_id);
        CREATE INDEX IF NOT EXISTS idx_task_runs_task_id ON task_runs(task_id);
        CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
        CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
        CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);
      `,
    },
  ];

  for (const migration of migrations) {
    if (!appliedVersions.has(migration.version)) {
      db.run(migration.sql);
      db.run('INSERT INTO schema_migrations (version) VALUES (?)', [migration.version]);
    }
  }
}

/**
 * Сохраняет базу данных в файл (для персистентности в Tauri).
 */
export async function saveDbToFile(db: any) {
  try {
    // Только в Node.js окружении (Tauri бэкенд)
    if (typeof window === 'undefined') {
      const fs = await import('fs');
      const dir = appDataDir();
      const dbPath = path.join(dir, 'ai-panel.db');
      const data = db.export();
      fs.writeFileSync(dbPath, Buffer.from(data));
    }
  } catch {
    // Браузерная среда или ошибка доступа - игнорируем
  }
}

/* ============================================================
   AGENTS
   ============================================================ */

export function dbListAgents(db: any): AgentRow[] {
  const rows = db.prepare('SELECT * FROM agents ORDER BY name ASC').all() as any[];
  return rows.map((r) => ({
    ...r,
    tools: typeof r.tools === 'string' ? r.tools : JSON.stringify(r.tools),
    permissions: typeof r.permissions === 'string' ? r.permissions : JSON.stringify(r.permissions),
    memory_settings: typeof r.memory_settings === 'string' ? r.memory_settings : JSON.stringify(r.memory_settings),
  })) as AgentRow[];
}

export function dbGetAgent(db: any, id: string): AgentRow | undefined {
  const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(id) as any;
  if (!row) return undefined;
  return {
    ...row,
    tools: typeof row.tools === 'string' ? row.tools : JSON.stringify(row.tools),
    permissions: typeof row.permissions === 'string' ? row.permissions : JSON.stringify(row.permissions),
    memory_settings: typeof row.memory_settings === 'string' ? row.memory_settings : JSON.stringify(row.memory_settings),
  } as AgentRow;
}

export function dbUpsertAgent(db: any, agent: Partial<AgentRow> & { id: string }) {
  const existing = dbGetAgent(db, agent.id);
  const now = new Date().toISOString();

  if (existing) {
    const fields = Object.keys(agent).filter((k) => k !== 'id');
    const setClause = fields.map((f) => `${f} = ?`).join(', ');
    const values = fields.map((f) => {
      const v = (agent as any)[f];
      return typeof v === 'object' ? JSON.stringify(v) : v;
    });
    values.push(now, agent.id);
    db.run(`UPDATE agents SET ${setClause}, updated_at = ? WHERE id = ?`, ...values);
  } else {
    const fields = ['id', ...Object.keys(agent)];
    const placeholders = fields.map(() => '?').join(', ');
    const values = fields.map((f) => {
      const v = (agent as any)[f];
      return typeof v === 'object' ? JSON.stringify(v) : v;
    });
    values.push(now);
    db.run(`INSERT INTO agents (${fields.join(', ')}, updated_at) VALUES (${placeholders}, ?)`, ...values);
  }
  return dbGetAgent(db, agent.id)!;
}

/* ============================================================
   AGENT MEMORY
   ============================================================ */

export function dbGetAgentMemory(db: any, agentId: string): AgentMemoryRow[] {
  const rows = db
    .prepare(
      'SELECT * FROM agent_memory WHERE agent_id = ? ORDER BY updated_at DESC'
    )
    .all(agentId) as any[];
  return rows as AgentMemoryRow[];
}

export function dbUpsertAgentMemory(db: any, memory: Partial<AgentMemoryRow> & { id: string }) {
  const now = new Date().toISOString();
  const fields = Object.keys(memory).filter((k) => k !== 'id');
  const setClause = fields.map((f) => `${f} = ?`).join(', ');
  const values = fields.map((f) => (memory as any)[f]);
  values.push(now, memory.id);
  db.run(`UPDATE agent_memory SET ${setClause}, updated_at = ? WHERE id = ?`, ...values);
  return db.prepare('SELECT * FROM agent_memory WHERE id = ?').get(memory.id) as AgentMemoryRow;
}

/* ============================================================
   KNOWLEDGE ENTRIES
   ============================================================ */

export function dbListKnowledgeEntries(
  db: any,
  filter?: { type?: string; source?: string; project_id?: string }
): KnowledgeEntryRow[] {
  let sql = 'SELECT * FROM knowledge_entries WHERE is_outdated = 0';
  const params: any[] = [];

  if (filter?.type) {
    sql += ' AND type = ?';
    params.push(filter.type);
  }
  if (filter?.source) {
    sql += ' AND source = ?';
    params.push(filter.source);
  }
  if (filter?.project_id) {
    sql += ' AND project_id = ?';
    params.push(filter.project_id);
  }

  sql += ' ORDER BY updated_at DESC';
  return db.prepare(sql).all(...params) as KnowledgeEntryRow[];
}

export function dbUpsertKnowledgeEntry(
  db: any,
  entry: Partial<KnowledgeEntryRow> & { id: string }
) {
  const now = new Date().toISOString();
  const fields = Object.keys(entry).filter((k) => k !== 'id');
  const setClause = fields.map((f) => `${f} = ?`).join(', ');
  const values = fields.map((f) => (entry as any)[f]);
  values.push(now, entry.id);
  db.run(`UPDATE knowledge_entries SET ${setClause}, updated_at = ? WHERE id = ?`, ...values);
  return db.prepare('SELECT * FROM knowledge_entries WHERE id = ?').get(entry.id) as KnowledgeEntryRow;
}

/* ============================================================
   SESSIONS
   ============================================================ */

export function dbListSessions(db: any): SessionRow[] {
  return db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all() as SessionRow[];
}

export function dbGetSession(db: any, id: string): SessionRow | undefined {
  return db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
}

export function dbUpsertSession(db: any, session: Partial<SessionRow> & { id: string }) {
  const now = new Date().toISOString();
  const fields = Object.keys(session).filter((k) => k !== 'id');
  const setClause = fields.map((f) => `${f} = ?`).join(', ');
  const values = fields.map((f) => (session as any)[f]);
  values.push(now, session.id);
  db.run(`UPDATE sessions SET ${setClause}, updated_at = ? WHERE id = ?`, ...values);
  return dbGetSession(db, session.id)!;
}

/* ============================================================
   MESSAGES
   ============================================================ */

export function dbGetMessages(db: any, sessionId: string): MessageRow[] {
  return db
    .prepare(
      'SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC'
    )
    .all(sessionId) as MessageRow[];
}

export function dbInsertMessage(db: any, message: Partial<MessageRow> & { id: string }) {
  const fields = Object.keys(message).filter((k) => k !== 'id');
  const placeholders = fields.map(() => '?').join(', ');
  const values = fields.map((f) => {
    const v = (message as any)[f];
    return typeof v === 'object' ? JSON.stringify(v) : v;
  });
  db.run(`INSERT INTO messages (${fields.join(', ')}) VALUES (${placeholders})`, ...values);
  return db.prepare('SELECT * FROM messages WHERE id = ?').get(message.id) as MessageRow;
}

/* ============================================================
   TASKS
   ============================================================ */

export function dbListTasks(db: any): TaskRow[] {
  return db.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all() as TaskRow[];
}

export function dbGetTask(db: any, id: string): TaskRow | undefined {
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
}

export function dbUpsertTask(db: any, task: Partial<TaskRow> & { id: string }) {
  const now = new Date().toISOString();
  const fields = Object.keys(task).filter((k) => k !== 'id');
  const setClause = fields.map((f) => `${f} = ?`).join(', ');
  const values = fields.map((f) => {
    const v = (task as any)[f];
    return typeof v === 'object' ? JSON.stringify(v) : v;
  });
  values.push(now, task.id);
  db.run(`UPDATE tasks SET ${setClause}, updated_at = ? WHERE id = ?`, ...values);
  return dbGetTask(db, task.id)!;
}

/* ============================================================
   EVENTS
   ============================================================ */

export function dbInsertEvent(db: any, event: Partial<EventRow> & { id: string }) {
  const fields = Object.keys(event).filter((k) => k !== 'id');
  const placeholders = fields.map(() => '?').join(', ');
  const values = fields.map((f) => {
    const v = (event as any)[f];
    return typeof v === 'object' ? JSON.stringify(v) : v;
  });
  db.run(`INSERT INTO events (${fields.join(', ')}) VALUES (${placeholders})`, ...values);
}

export function dbListEvents(
  db: any,
  limit: number = 100
): EventRow[] {
  return db
    .prepare('SELECT * FROM events ORDER BY timestamp DESC LIMIT ?')
    .all(limit) as EventRow[];
}

/* ============================================================
   APPROVALS
   ============================================================ */

export function dbListApprovals(db: any): ApprovalRow[] {
  return db
    .prepare('SELECT * FROM approvals ORDER BY requested_at DESC')
    .all() as ApprovalRow[];
}

export function dbGetApproval(db: any, id: string): ApprovalRow | undefined {
  return db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as ApprovalRow | undefined;
}

export function dbUpsertApproval(db: any, approval: Partial<ApprovalRow> & { id: string }) {
  const fields = Object.keys(approval).filter((k) => k !== 'id');
  const setClause = fields.map((f) => `${f} = ?`).join(', ');
  const values = fields.map((f) => (approval as any)[f]);
  db.run(`UPDATE approvals SET ${setClause} WHERE id = ?`, ...values, approval.id);
  return dbGetApproval(db, approval.id)!;
}

export function dbInsertApproval(db: any, approval: Partial<ApprovalRow> & { id: string }) {
  const fields = Object.keys(approval).filter((k) => k !== 'id');
  const placeholders = fields.map(() => '?').join(', ');
  const values = fields.map((f) => (approval as any)[f]);
  db.run(`INSERT INTO approvals (${fields.join(', ')}) VALUES (${placeholders})`, ...values);
}
