# Архитектурный отчёт: AI Learning Coordinator (MVP)

**Версия:** 1.0  
**Статус:** проектное исследование (без изменений в коде)  
**Дата:** 02.12.2026  
**Автор:** OpenCode Architect (роль architect)  
**Язык:** русский

---

## 1. Резюме архитектуры

AI Learning Coordinator — автономное Windows-десктопное приложение (Tauri 2 + React + TypeScript), которое использует существующий движок OpenCode в качестве AI-рантайма. Приложение управляет командой агентов (Coordinator, Architect, Teacher, Researcher, Developer, Reviewer, Mentor), ведёт личные диалоги, коллективные обсуждения (AI Council), автономную координацию задач (Coordinator Mode), общую базу знаний и изолированную личную память агентов, а также обеспечивает контроль разрешений с обязательным пользовательским подтверждением опасных действий.

Ядро приложения (Local Application Core) реализуется на Node.js + TypeScript и взаимодействует с OpenCode через официальный HTTP SDK `@opencode-ai/sdk`, подключаясь к экземпляру OpenCode Server (`opencode serve`) или запуская его встроенно через `createOpencode()`. Tauri 2 обеспечивает desktop-оболочку, IPC, безопасный доступ к файловой системе и жизненный цикл приложения. Хранилище приложения — SQLite (лучшая библиотека будет выбрана на этапе прототипирования, например `better-sqlite3`).

Все решения ниже разделены на:
- **Подтверждено документацией** — факты из официальной документации OpenCode, Tauri, npm.
- **Архитектурная рекомендация** — обоснованный выбор, требующий утверждения.
- **Требует экспериментальной проверки** — гипотеза, которую надо подтвердить прототипом.

---

## 2. Рекомендуемый стек с обоснованием

| Слой | Рекомендация | Обоснование | Статус решения |
|---|---|---|---|
| Desktop Framework | **Tauri 2** | Нативный Windows GUI, маленький бандл (~600 КБ + вебвью), Rust backend, безопасный IPC,支持任何 frontend-стек | Подтверждено документацией (v2.tauri.app) |
| UI | **React + TypeScript** | Указано в ТЗ, широкая экосистема, хорошая совместимость с Tauri | Подтверждено документацией |
| Desktop Bridge | **Tauri (Rust)** | Жизненный цикл ядра, IPC, безопасный доступ к FS, управление процессами | Архитектурная рекомендация |
| Local Application Core | **Node.js + TypeScript** | Прямая совместимость с `@opencode-ai/sdk`, 단순ность интеграции с OpenCode | Архитектурная рекомендация (требует проверки упаковки в Tauri) |
| AI Runtime | **OpenCode (существующий)** | Использовать установленный OpenCode как движок агентов, не дублировать его внутреннюю БД | Подтверждено ТЗ |
| SDK OpenCode | **`@opencode-ai/sdk`** | Официальный TypeScript-клиент для OpenCode Server, типизация из OpenAPI, поддержка сессий, сообщений, SSE-событий, разрешений | Подтверждено документацией (open-code.ai/en/docs/sdk) |
| Режим связи с OpenCode | **OpenCode Server (`opencode serve`)** + клиентский SDK | `opencode serve` на порту 4096, OpenAPI 3.1, SSE-поток событий, подключение через `createOpencodeClient` | Подтверждено документацией (open-code.ai/en/docs/server) |
| Альтернативная связь | `createOpencode()` (встроенный сервер + клиент) | Запускает сервер внутри процесса ядра, нет сетевого хопа | Требует экспериментальной проверки |
| Хранилище приложения | **SQLite** (локальный файл) | Указано в ТЗ, надежное встроенное хранилище, нет отдельного сервера | Подтверждено ТЗ |
| Библиотека SQLite для Node.js | `better-sqlite3` или `sql.js` | Выбрать на этапе прототипирования; `better-sqlite3` — нативная синхронная, `sql.js` — чистый JS без компиляции | Требует экспериментальной проверки |
| Упаковка Windows | Tauri MSI / NSIS / Inno Setup | Стандартная цепочка сборки Tauri для Windows | Подтверждено документацией Tauri |
| Диаграммы / ER | Mermaid / Draw.io | Документирование, не входит в сборку | Рекомендация |

### Критическое замечание по версии OpenCode

В ТЗ указано OpenCode 2.4.3, но в тестовой среде команда `opencode` **не найдена** в PATH (`where opencode` не вернул результат; установка не обнаружена в типичных директориях). SDK из npm (`@opencode-ai/sdk`) имеет версии `0.1.0-alpha.*` (судя по libraries.io), тогда как документация ссылается на `SDK 1.18.31` — возможны несоответствия версий между документацией, пакетом и実際 установленным OpenCode. Перед началом реализации необходимо:

1. Установить OpenCode (если отсутствует) и確認 его точную версию (`opencode --version`).
2. Установить `@opencode-ai/sdk` и сверить его версию с версией OpenCode.
3. Проверить, что `opencode serve` запускается и отвечает на `http://127.0.0.1:4096/global/health`.

### Важное уточнение по пакетам SDK

Обнаружено два разных npm-пакета:
- **`@opencode-ai/sdk`** — официальный клиент для OpenCode Server (HTTP + SSE), используется в документации open-code.ai/en/docs/sdk. **Это пакет, который следует использовать.**
- **`@opencode/sdk`** — другой пакет ("In-process OpenCode host for Promise and Effect applications", версия `0.0.0-dev-...`), не является прямым аналогом и не должен считаться автоматически совместимым.

ТЗ верно предостерегает от автоматического совпадения старых и новых пакетов.

---

## 3. Схема компонентов

```
┌─────────────────────────────────────────────────────────────┐
│                   Windows Desktop (Tauri 2)                 │
│  ┌─────────────┐  ┌─────────────┐  ┌───────────────────┐   │
│  │  React UI   │  │ Tauri Core  │  │  Node.js Core     │   │
│  │ (TypeScript)│  │   (Rust)    │  │  (Application     │   │
│  │             │  │             │  │   Local Core)     │   │
│  └──────┬──────┘  └──────┬──────┘  └─────────┬─────────┘   │
│         │                │                   │              │
│         │ IPC (invoke)   │ IPC (invoke)      │ HTTP/SSE     │
│         │                │                   │ (localhost:4096)│
│         ▼                ▼                   ▼              │
│  ┌───────────────────────────────────────────────────────┐  │
│  │              Tauri IPC Bridge (Rust)                  │  │
│  │  - commands: agent.list, session.create, prompt.send, │  │
│  │    task.create, approval.respond, core.start, ...     │  │
│  │  - events: agent.status.changed, session.message...   │  │
│  │  - FS: safe read/write within allowed scope           │  │
│  │  - process: spawn/stop OpenCode server                │  │
│  └───────────────────────────────────────────────────────┘  │
│         │                                                   │
│         ▼                                                   │
│  ┌───────────────────────────────────────────────────────┐  │
│  │              OpenCode Server (opencode serve)         │  │
│  │  Port 4096, OpenAPI 3.1, SSE events                   │  │
│  │  - Agents: Coordinator, Architect, Teacher, ...       │  │
│  │  - Sessions, Messages, Tools, Permissions             │  │
│  └───────────────────────────────────────────────────────┘  │
│         │                                                   │
│         ▼                                                   │
│  ┌───────────────────────────────────────────────────────┐  │
│  │              SQLite (application.db)                  │  │
│  │  - agents, agent_memory, knowledge_entries,           │  │
│  │    sessions, conversations, messages, tasks, ...      │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Границы ответственности

| Компонент | Отвечает за | Не отвечает за |
|---|---|---|
| React UI | Отрисовка, навигация, пользовательский ввод, отображение событий | Прямой доступ к OpenCode API, прямая работа с SQLite, системные команды |
| Tauri Core (Rust) | Жизненный цикл окна, IPC, безопасный FS, запуск/остановка Node.js ядра, запуск/остановка OpenCode сервера | Бизнес-логика агентов, маршрутизация задач, формирование ответов ИИ |
| Node.js Core | Coordinator, маршрутизация задач, управление сессиями, работа с OpenCode SDK, память, события, разрешения | Отрисовка UI, прямой доступ к дисплею, системные вызовы вне Tauri |
| OpenCode Server | Выполнение ИИ-сессий, вызовы инструментов, streaming-ответы, управление правами OpenCode | Хранение приложения (таблицы tasks, knowledge и т.д. — вне OpenCode) |
| SQLite | Персистентные данные приложения | Внутренняя база OpenCode (не дублировать) |

---

## 4. Структура каталогов будущего проекта

```text
ai-panel/
├── src-tauri/                     # Rust часть Tauri
│   ├── src/
│   │   ├── main.rs                # Точка входа Tauri, настройка окон и плагинов
│   │   ├── core.rs                # Запуск/остановка Node.js ядра и OpenCode сервера
│   │   ├── ipc.rs                 # Tauri команды (invoke) и события (emit)
│   │   ├── fs.rs                  # Безопасные операции с файловой системой
│   │   └── process.rs             # Управление дочерними процессами (node, opencode)
│   ├── Cargo.toml                 # Зависимости Rust (tauri, serde, tokio и т.д.)
│   ├── tauri.conf.json            # Конфигурация Tauri (разрешения, окна, боковая панель)
│   └── build.rs                   # Сборка (опционально)
├── src/                           # React + TypeScript UI
│   ├── components/                # Переиспользуемые компоненты
│   │   ├── AgentCard.tsx
│   │   ├── AgentGraph.tsx         # Визуализация графа агентов
│   │   ├── ChatPanel.tsx
│   │   ├── EventStream.tsx        # Поток событий
│   │   ├── ApprovalDialog.tsx     # Диалог подтверждения действия
│   │   └── TaskCard.tsx
│   ├── pages/                     # Страницы приложения
│   │   ├── CommandCenter.tsx
│   │   ├── PersonalChat.tsx
│   │   ├── AICouncil.tsx
│   │   ├── TaskManager.tsx
│   │   ├── LearningCenter.tsx
│   │   ├── ProjectWorkspace.tsx
│   │   ├── AgentStudio.tsx
│   │   ├── MemoryKnowledge.tsx
│   │   └── SettingsPermissions.tsx
│   ├── services/                  # Слой связи с ядром
│   │   ├── tauri.ts               # Обёртка над tauri invoke/event
│   │   ├── api.ts                 # Клиент OpenCode SDK (обёртка)
│   │   └── events.ts              # Подписка на события ядра
│   ├── store/                     # Состояние UI (zustand / redux / context)
│   │   ├── agents.ts
│   │   ├── sessions.ts
│   │   ├── tasks.ts
│   │   └── events.ts
│   ├── lib/                       # Утилиты
│   │   ├── db.ts                  # SQLite клиент (через Tauri или Node)
│   │   └── permissions.ts         # Проверка разрешений на стороне UI
│   ├── types/                     # TypeScript типы
│   │   ├── agent.ts
│   │   ├── session.ts
│   │   ├── message.ts
│   │   ├── task.ts
│   │   ├── event.ts
│   │   └── approval.ts
│   ├── App.tsx
│   └── main.tsx
├── core/                          # Node.js Local Application Core (отдельный процесс или встроен)
│   ├── src/
│   │   ├── index.ts               # Точка входа ядра
│   │   ├── coordinator.ts         # Логика Coordinator агента
│   │   ├── router.ts              # Маршрутизация задач между агентами
│   │   ├── sessionManager.ts      # Управление сессиями OpenCode
│   │   ├── opencodeClient.ts      # Обёртка над @opencode-ai/sdk
│   │   ├── memory.ts              # Работа с памятью (общая + личная)
│   │   ├── eventBus.ts            # Сбор и трансляция событий
│   │   ├── permissionService.ts   # Проверка разрешений, запросы подтверждения
│   │   ├── db.ts                  # SQLite запросы (приложения)
│   │   └── types.ts               # Типы ядра
│   ├── package.json               # Зависимости Node (better-sqlite3, @opencode-ai/sdk)
│   └── tsconfig.json
├── prisma/                        # Схемы и миграции SQLite (опционально, если Prisma)
│   ├── schema.prisma
│   └── migrations/
├── docs/                          # Документация, ER-диаграммы
├── .gitignore
├── package.json                   # Корневой (UI + Tauri devDeps)
├── pnpm-lock.yaml / yarn.lock
├── tauri.conf.json                # Дублирует src-tauri/tauri.conf.json (зависит от шаблона)
└── README.md
```

> **Примечание:** genaя структура зависит от шаблона `create-tauri-app`. Если ядро Node.js запускается как отдельный процесс, его `package.json` живёт в `core/`. Если встроено — зависимости объединяются с корневыми.

---

## 5. Схема потоков данных

### 5.1 Личный чат (Personal Chat)

```
Пользователь → UI (React) → Tauri IPC (invoke "session.prompt")
                                          ↓
                                  Node.js Core (sessionManager)
                                          ↓
                          OpenCode SDK (client.session.prompt)
                                          ↓
                                  OpenCode Server (localhost:4096)
                                          ↓
                          SSE поток → Node.js Core → Tauri IPC (emit) → UI
                                          ↓
                                  SQLite (сохранение сообщений)
```

### 5.2 AI Council

```
Пользователь → UI → Tauri → Node.js Core
                                          ↓
                           Coordinator создаёт обсуждение
                                          ↓
         Для каждого участника: отдельная сессия OpenCode (SSE)
                                          ↓
         Результаты собираются Coordinator → сравнение → итоговый отчёт
                                          ↓
                                    UI отображает авторство каждого
```

### 5.3 Coordinator Mode

```
Пользователь → UI → Tauri → Node.js Core (Coordinator)
                                          ↓
                           Декомпозиция задачи на подзадачи
                                          ↓
                           Назначение исполнителей (агенты OpenCode)
                                          ↓
                           Контроль выполнения, сбор результатов
                                          ↓
                           Подтверждение опасных действий (UI → пользователь)
                                          ↓
                           Итоговый отчёт пользователю
```

### 5.4 Событийный поток

```
OpenCode Server SSE (/event, /global/event)
        ↓
Node.js Core (перехват, обогащение, фильтрация)
        ↓
Tauri IPC emit → UI (отображение в реальном времени)
        ↓
SQLite (события, для восстановления после перезапуска)
```

### 5.5 Запрос на подтверждение (approval)

```
Агент (OpenCode) → Node.js Core (permissionService)
                                          ↓
                    Разрешение не найдено → status "ask"
                                          ↓
                    Tauri IPC emit "approval.requested" → UI
                                          ↓
                    Пользователь: Allow once / Allow always / Reject
                                          ↓
                    UI → Tauri → Node.js Core → OpenCode (ответ на permission)
                                          ↓
                    Результат → agente (продолжение или отказ)
```

---

## 6. Схема базы данных (SQLite, ER)

Ниже — ER-диаграмма в Mermaid и перечень таблиц с полями для MVP.

### 6.1 ER-диаграмма (Mermaid)

```mermaid
erDiagram
    agents ||--o{ agent_memory : has
    agents ||--o{ sessions : owns
    agents ||--o{ task_runs : executes
    agents ||--o{ approvals : requests
    projects ||--o{ tasks : contains
    projects ||--o{ learning_plans : owns
    sessions ||--o{ conversations : contains
    sessions ||--o{ messages : has
    conversations ||--o{ messages : has
    tasks ||--o{ task_dependencies : depends_on
    tasks ||--o{ task_runs : has
    tasks ||--o{ events : generates
    task_dependencies ||--o{ tasks : predecessor
    task_dependencies ||--o{ tasks : successor
    learning_plans ||--o{ learning_modules : contains
    learning_modules ||--o{ learning_assignments : assigns
    knowledge_entries ||--o{ tasks : related_to
    agent_memory ||--o{ sessions : context_for
    settings }o--|| agents : belongs_to_agent
```

### 6.2 Таблицы и поля (только MVP)

#### `agents`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | Стабильный идентификатор агента |
| name | TEXT NOT NULL | Название агента |
| description | TEXT | Описание роли |
| system_instructions | TEXT | Системный промпт |
| model_provider | TEXT NOT NULL | Провайдер модели (anthropic, openai, ...) |
| model_id | TEXT NOT NULL | Идентификатор модели |
| tools | TEXT (JSON) | Массив доступных инструментов |
| permissions | TEXT (JSON) | Права агента |
| memory_settings | TEXT (JSON) | Настройки памяти |
| status | TEXT NOT NULL DEFAULT 'offline' | online / offline / busy / error |
| is_builtin | INTEGER NOT NULL DEFAULT 1 | 1 = агент OpenCode, 0 = кастомный |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| updated_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `agent_memory`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| agent_id | TEXT FK → agents.id |
| key | TEXT NOT NULL | Ключ записи памяти |
| value | TEXT NOT NULL | Значение (JSON или текст) |
| source | TEXT NOT NULL | Происхождение: 'observation', 'decision', 'task_result', 'note' |
| project_id | TEXT FK → projects.id (опц.) |
| task_id | TEXT FK → tasks.id (опц.) |
| session_id | TEXT FK → sessions.id (опц.) |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| updated_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `knowledge_entries` (общая база знаний)
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| title | TEXT NOT NULL |
| content | TEXT NOT NULL |
| type | TEXT NOT NULL | 'fact' / 'assumption' / 'recommendation' |
| source | TEXT NOT NULL | Кто создал: agent_id / user / system |
| project_id | TEXT FK → projects.id (опц.) |
| task_id | TEXT FK → tasks.id (опц.) |
| session_id | TEXT FK → sessions.id (опц.) |
| is_outdated | INTEGER DEFAULT 0 |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| updated_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `sessions`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK | ID сессии OpenCode (или внутренний) |
| agent_id | TEXT FK → agents.id |
| title | TEXT |
| type | TEXT NOT NULL | 'personal' / 'council' / 'coordinator' |
| status | TEXT NOT NULL DEFAULT 'active' | active / completed / aborted / error |
| opencode_session_id | TEXT | Внутренний ID сессии OpenCode (для связи) |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| updated_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| completed_at | DATETIME |

#### `conversations`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| session_id | TEXT FK → sessions.id |
| title | TEXT |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `messages`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| session_id | TEXT FK → sessions.id |
| conversation_id | TEXT FK → conversations.id (опц.) |
| role | TEXT NOT NULL | 'user' / 'assistant' / 'system' / 'tool' |
| agent_id | TEXT FK → agents.id (кто autor) |
| content | TEXT |
| parts | TEXT (JSON) | Структура частей сообщения OpenCode |
| tool_calls | TEXT (JSON) | Вызовы инструментов |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `tasks`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| title | TEXT NOT NULL |
| description | TEXT |
| initiator | TEXT NOT NULL | 'user' / 'coordinator' / 'agent' |
| assignee_id | TEXT FK → agents.id |
| project_id | TEXT FK → projects.id (опц.) |
| priority | TEXT NOT NULL DEFAULT 'medium' | low / medium / high / critical |
| status | TEXT NOT NULL DEFAULT 'draft' | draft / pending / assigned / running / review / completed / waiting_approval / blocked / failed / cancelled |
| depends_on | TEXT (JSON) | ID зависимых задач (также отдельная таблица task_dependencies) |
| due_at | DATETIME (опц.) |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| completed_at | DATETIME |
| results | TEXT (JSON) | Результаты выполнения |
| created_by_agent_id | TEXT FK → agents.id (опц.) |

#### `task_dependencies`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| task_id | TEXT FK → tasks.id |
| depends_on_task_id | TEXT FK → tasks.id |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `task_runs`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| task_id | TEXT FK → tasks.id |
| agent_id | TEXT FK → agents.id |
| session_id | TEXT FK → sessions.id |
| status | TEXT NOT NULL | running / completed / failed / cancelled |
| started_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| finished_at | DATETIME |
| output | TEXT (JSON) |
| error | TEXT |

#### `events`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| type | TEXT NOT NULL | agent.status.changed / session.message.received / ... |
| source | TEXT NOT NULL | agent_id / system / user |
| payload | TEXT (JSON) | Полезная нагрузка события |
| timestamp | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `projects`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| name | TEXT NOT NULL |
| description | TEXT |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| updated_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `learning_plans`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| title | TEXT NOT NULL |
| description | TEXT |
| project_id | TEXT FK → projects.id (опц.) |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `learning_modules`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| plan_id | TEXT FK → learning_plans.id |
| title | TEXT NOT NULL |
| order_index | INTEGER |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `learning_assignments`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| module_id | TEXT FK → learning_modules.id |
| agent_id | TEXT FK → agents.id |
| status | TEXT NOT NULL DEFAULT 'pending' |
| assigned_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

#### `approvals`
| Поле | Тип | Описание |
|---|---|---|
| id | TEXT PK |
| initiator | TEXT NOT NULL | agent_id / system |
| agent_id | TEXT FK → agents.id |
| action | TEXT NOT NULL | Описание действия |
| target_resource | TEXT NOT NULL | Целевой ресурс |
| consequences | TEXT | Возможные последствия |
| status | TEXT NOT NULL DEFAULT 'pending' | pending / approved / rejected / expired |
| requested_at | DATETIME DEFAULT CURRENT_TIMESTAMP |
| resolved_at | DATETIME |
| resolved_by | TEXT (user_id) |
| response | TEXT | 'once' / 'always' / 'reject' |

#### `settings`
| Поле | Тип | Описание |
|---|---|---|
| key | TEXT PK |
| value | TEXT |
| agent_id | TEXT FK → agents.id (опц., для настроек агента) |
| updated_at | DATETIME DEFAULT CURRENT_TIMESTAMP |

### 6.3 Индексы (MVP)

- `agents.status`
- `sessions.agent_id`, `sessions.status`
- `messages.session_id`, `messages.created_at`
- `tasks.status`, `tasks.assignee_id`, `tasks.project_id`
- `task_dependencies.task_id`, `task_dependencies.depends_on_task_id`
- `events.timestamp`, `events.type`
- `knowledge_entries.type`, `knowledge_entries.source`
- `agent_memory.agent_id`
- `approvals.status`, `approvals.requested_at`

### 6.4 Миграции и резервное копирование

- Миграции версии schema (1, 2, ...) хранятся в виде SQL-файлов, применяются при старте ядра в транзакции.
- Резервное копирование: копия `.db` файла в папку `backups/` при старте и по расписанию (раз в день).
- Восстановление: выбор файла бэкапа через UI, остановка ядра, замена БД, перезапуск.

> **Важно:** внутренняя база OpenCode не дублируется и не трогается. SQLite хранит только данные приложения AI Learning Coordinator.

---

## 7. Контракты API и событий

### 7.1 Tauri IPC команды (UI ↔ Core)

| Команда | Направление | Описание | Параметры | Ответ |
|---|---|---|---|---|
| `core.start` | UI → Core | Запуск Local Application Core | — | `{ ok: boolean }` |
| `core.stop` | UI → Core | Остановка ядра | — | `{ ok: boolean }` |
| `agent.list` | UI → Core | Получить список агентов | — | `{ agents: Agent[] }` |
| `agent.get` | UI → Core | Карточка агента | `{ id }` | `{ agent }` |
| `session.create` | UI → Core | Создать сессию | `{ agentId, title, type }` | `{ session }` |
| `session.list` | UI → Core | Список сессий | — | `{ sessions: Session[] }` |
| `session.messages` | UI → Core | История сообщений | `{ sessionId }` | `{ messages: Message[] }` |
| `session.prompt` | UI → Core | Отправить сообщение | `{ sessionId, parts, model? }` | `{ message }` |
| `session.abort` | UI → Core | Прервать выполнение | `{ sessionId }` | `{ ok }` |
| `task.create` | UI → Core | Создать задачу | `{ title, description, ... }` | `{ task }` |
| `task.list` | UI → Core | Список задач | — | `{ tasks: Task[] }` |
| `approval.respond` | UI → Core | Ответ на подтверждение | `{ approvalId, response }` | `{ ok }` |
| `knowledge.read` | UI → Core | Чтение базы знаний | `{ filter? }` | `{ entries }` |
| `knowledge.write` | UI → Core | Запись в базу знаний | `{ entry }` | `{ id }` |
| `memory.read` | UI → Core | Чтение личной памяти агента | `{ agentId }` | `{ entries }` |
| `event.subscribe` | UI → Core | Подписка на события | — | stream событий |

### 7.2 Tauri IPC события (Core → UI)

| Событие | Полезная нагрузка | Описание |
|---|---|---|
| `agent.status.changed` | `{ agentId, status }` | Статус агента изменился |
| `session.created` | `{ session }` | Новая сессия |
| `session.message.received` | `{ sessionId, message }` | Новое сообщение |
| `agent.tool.started` | `{ sessionId, tool, params }` | Начался вызов инструмента |
| `agent.tool.completed` | `{ sessionId, tool, result }` | Инструмент завершён |
| `agent.tool.failed` | `{ sessionId, tool, error }` | Инструмент упал |
| `task.created` | `{ task }` | Новая задача |
| `task.assigned` | `{ taskId, agentId }` | Задача назначена |
| `task.progress` | `{ taskId, percent, note }` | Прогресс задачи |
| `task.completed` | `{ taskId, result }` | Задача завершена |
| `approval.requested` | `{ approval }` | Требуется подтверждение |
| `approval.resolved` | `{ approvalId, response }` | Подтверждение получено |
| `system.error` | `{ code, message, source }` | Ошибка системы |

### 7.3 OpenCode Server API (используется ядром через SDK)

| Ресурс | Метод | Путь | Назначение |
|---|---|---|---|
| global | GET | `/global/health` | Проверка здоровья и версии сервера |
| global | GET | `/global/event` | Глобальные события (SSE) |
| agent | GET | `/agent` | Список агентов OpenCode |
| session | GET | `/session` | Список сессий |
| session | POST | `/session` | Создать сессию |
| session | GET | `/session/:id` | Детали сессии |
| session | POST | `/session/:id/message` | Отправить сообщение |
| session | POST | `/session/:id/prompt_async | Асинхронное сообщение |
| session | POST | `/session/:id/abort` | Прервать сессию |
| session | GET | `/session/:id/messages` | Сообщения сессии |
| session | POST | `/session/:id/permissions/:permissionID` | Ответ на запрос разрешения |
| config | GET | `/config/providers` | Провайдеры и модели |
| event | GET | `/event` | Поток событий (SSE) |
| files | GET | `/file/content?path=` | Чтение файла |
| tools | GET | `/experimental/tool/ids` | Список инструментов |

### 7.4 Формат события системы

```json
{
  "id": "evt_...",
  "type": "agent.tool.started",
  "source": "agent_developer_01",
  "timestamp": "2026-12-02T10:00:00Z",
  "payload": {
    "sessionId": "sess_...",
    "tool": "edit",
    "params": { "path": "src/index.ts" }
  }
}
```

---

## 8. Модель безопасности

### 8.1 Принцип

Автономность внутри явно выданных полномочий. UI не имеет произвольного доступа к системным командам. Все операции с файловой системой проходят через Tauri IPC с ограничениями. OpenCode использует свою собственную систему разрешений (allow/deny/ask), поверх которой накладывается слой подтверждений приложения.

### 8.2 Уровни действий

| Уровень | Примеры | Требует подтверждения |
|---|---|---|
| Без подтверждения | Чтение разрешённого контекста, анализ, подготовка планов, ответы, внутренние обсуждения, запись рабочих заметок | Нет |
| С подтверждением | Изменение пользовательских файлов, установка зависимостей, запуск опасных команд, изменение системных настроек, удаление данных, миграции БД, публикация, отправка конфиденциальных данных наружу | Да — явное согласие пользователя |
| Запрещено без отдельного разрешения | Удаление Docker volumes, изменение существующих проектов, уничтожение данных, раскрытие секретов, необратимые операции | Да — отдельное разрешение |

### 8.3 Механизм подтверждения

1. Агент (через OpenCode SDK) получает статус `ask` на действие.
2. Node.js Core создаёт запись в таблице `approvals` со статусом `pending`.
3. Tauri IPC эмитит событие `approval.requested` в UI.
4. UI отображает диалог с: инициатором, агентом, описанием действия, целевым ресурсом, возможными последствиями, кнопками «Разрешить один раз» / «Разрешить всегда» / «Отклонить».
5. Пользователь выбирает действие → UI вызывает `approval.respond`.
6. Node.js Core пересылает ответ в OpenCode (`session.permissions/:permissionID`).
7. Результат записывается в `approvals` (status = approved/rejected, resolved_at, response).
8. Подтверждение «всегда» сохраняет паттерн как правило `allow` для проекта; не распространяется на автоматически схожие действия без повторного запроса.

### 8.4 Разделение прав OpenCode и приложения

- OpenCode свои права: `opencode.jsonc` с правилами `read`, `edit`, `shell`, `subagent` и т.д. (эффекты allow/deny/ask).
- Приложение свои права: таблица `approvals` + настройки в `settings`.
- При конфликте — действует более строгое правило (deny перекрывает ask/allow).

### 8.5 Защита секретов

- API-ключи и токены не хранятся в исходном коде.
- Конфиденциальные настройки через переменные окружения.
- Чтение `.env` файлов агентами — по умолчанию требует подтверждения (OpenCode default policy).
- UI не отображает значения секретов в логах и событиях.

---

## 9. План реализации по этапам

| Этап | Название | Основные задачи | Критерий приёмки |
|---|---|---|---|
| **1** | Технический прототип | Tauri 2 + React + TS скелет; проверка Node.js runtime; установка и проверка `@opencode-ai/sdk`; проверка совместимости с OpenCode; получение списка агентов; тест сессии и ответа | Приложение запускается в окне Windows; обнаруживает OpenCode; отображает реальных агентов; можно отправить сообщение и получить ответ |
| **2** | Диалоги | Личные чаты; потоковые ответы (SSE); история сессий; состояния агентов; прерывание выполнения | Реальный ответ от агента; видны события и вызовы инструментов; можно остановить выполнение; несколько независимых диалогов |
| **3** | AI Council | Несколько участников; отдельные сессии; сбор результатов; общий отчёт с сохранением авторства | AI Council получает ответы от нескольких отдельных сессий; авторство сохранено |
| **4** | Coordinator | Постоянный агент Coordinator; декомпозиция задач; назначение исполнителей; контроль выполнения; запросы подтверждения | Coordinator действительно распределяет задачи; опасное действие блокируется до подтверждения |
| **5** | Память | SQLite; общая база знаний; личная память агентов; контекст для агентов | История сохраняется после перезапуска; общая и личная память разделены |
| **6** | Command Center | Граф агентов; мониторинг; поток событий; карточки задач | Визуализация графа; отображение событий в реальном времени |
| **7** | Обучение и проекты | Учебные планы; задания; прогресс; рабочие пространства проектов | Рабочие пространства и учебные планы функционируют |

---

## 10. Критерии приёмки MVP (итоговые)

MVP считается готовым только если выполнены все 15 проверок из ТЗ:

1. Приложение запускается в отдельном окне Windows.
2. Приложение обнаруживает существующий OpenCode.
3. Отображает реальные настроенные агенты.
4. Пользователь может отправить сообщение настоящему агенту.
5. Пользователь получает реальный ответ.
6. Видны события выполнения и вызовы инструментов.
7. Пользователь может остановить выполнение.
8. Можно вести несколько независимых диалогов.
9. AI Council получает ответы от нескольких отдельных сессий.
10. Coordinator действительно распределяет задачи.
11. История сохраняется после перезапуска.
12. Общая и личная память разделены.
13. Опасное действие блокируется до подтверждения.
14. Ошибки подключения и выполнения корректно отображаются.
15. Существующие проекты, Docker volumes и данные пользователя не затрагиваются.

---

## 11. Технические риски

| Риск | Вероятность | Влияние | Митигация | Статус |
|---|---|---|---|---|
| OpenCode не установлен или версия не 2.4.3 | Высокая | Критично | Установить OpenCode, сверить версию перед этапом 1 | Требует действий пользователя |
| Несовместимость `@opencode-ai/sdk` с установленным OpenCode | Средняя | Высокое | Проверить версию пакета и сервера на прототипе; иметь резервный вариант — прямое HTTP/SSE подключение без SDK | Требует экспериментальной проверки |
| Проблемы упаковки Node.js ядра в Tauri для Windows | Средняя | Среднее | Прототипировать запуск Node.js как дочернего процесса через Rust; альтернатива — встроить через `createOpencode()` | Требует экспериментальной проверки |
| Tauri IPC ограничения на размер сообщений / Streaming | Низкая | Среднее | Разбивать большие потоки на чанки; использовать события вместо единого invoke для streaming | Архитектурная рекомендация |
| Конфликт прав OpenCode и приложения (deny/ask) | Средняя | Среднее | Единый сервис разрешений в ядре; чёткая матрица приоритетов | Архитектурная рекомендация |
| Потеря событий при перезапуске приложения | Низкая | Среднее | События в SQLite; восстановление состояния при старте | Архитектурная рекомендация |
| Блокировка UI при ожидании ответа OpenCode | Низкая | Среднее | Асинхронные IPC, потоковая выдача, неблокирующий UI | Архитектурная рекомендация |

### Спорные решения

1. **Запуск OpenCode Server отдельным процессом vs встроенный `createOpencode()`**: отдельный сервер надёжнее для управления жизненным циклом, но требует управления портом и процессом. Встроенный вариант проще, но связывает жизнь ядра и OpenCode. Рекомендуется отдельный сервер через `opencode serve` для MVP.

2. **SQLite библиотека**: `better-sqlite3` требует компиляции на целевой машине (требуются инструменты сборки Windows), `sql.js` не требует компиляции, но медленнее. Требует экспериментальной проверки в условиях Tauri.

3. **Хранение сессий OpenCode vs собственные**: сессии OpenCode живут в его внутренней БД; приложение хранит только ссылки и свои метаданные. Не дублировать внутреннюю БД OpenCode.

---

## 12. Вопросы, требующие решения пользователя

1. **Установлен ли OpenCode на этой машине?** Команда `opencode` не найдена. Нужно установить OpenCode и確認 версию (ожидается 2.4.3).
2. **Какая версия `@opencode-ai/sdk` следует использовать?** Нужно проверить совместимость с установленным OpenCode после установки.
3. **Запускать ли OpenCode Server как отдельный процесс (`opencode serve`) или встроенный сервер через `createOpencode()`?** Рекомендация: отдельный процесс.
4. **Какую библиотеку SQLite использовать в Node.js ядре?** `better-sqlite3` (нативная, нужна компиляция) или `sql.js` (чистый JS).
5. **Какие именно действия считаются «опасными» и требуют подтверждения в данном контексте?** Нужно уточнить список целевых ресурсов.
6. **Нужен ли пароль/защита OpenCode Server (`OPENCODE_SERVER_PASSWORD`) для локального подключения?** Рекомендация: без пароля для localhost, но с возможностью включить.
7. **Есть ли предпочтения по иконке/брендингу приложения для Windows?**
8. **Требуется ли автозапуск приложения с Windows?**

---

## 13. Обоснование решений (источники)

| Решение | Источник | Тип |
|---|---|---|
| Tauri 2 для Windows desktop | v2.tauri.app (документация) | Подтверждено документацией |
| React + TypeScript UI | v2.tauri.app (поддержка любого frontend-стека) | Подтверждено документацией |
| `@opencode-ai/sdk` как официальный клиент | open-code.ai/en/docs/sdk | Подтверждено документацией |
| `opencode serve` на порту 4096 | open-code.ai/en/docs/server | Подтверждено документацией |
| SSE события `/event`, `/global/event` | open-code.ai/en/docs/server | Подтверждено документацией |
| Разрешения allow/deny/ask, сохранение паттернов | open-code.ai/en/docs/permissions | Подтверждено документацией |
| Два разных SDK-пакета (`@opencode-ai/sdk` vs `@opencode/sdk`) | npm / libraries.io | Подтверждено документацией и реестром npm |
| OpenCode 2.4.3 не найден в системе | Проверка `where opencode` (не найдено) | Требует действий пользователя |
| Структура таблиц SQLite, статус задач, события | ТЗ пользователя (разделы 5.5, 7, 11) | Архитектурная рекомендация |
| Архитектура 5 слоёв (UI, Bridge, Core, Runtime, Storage) | ТЗ пользователя (раздел 5) | Архитектурная рекомендация |

---

## 14. Вывод

Архитектурное исследование завершено. Рекомендуемый стек: **Tauri 2 + React + TypeScript (UI), Rust (bridge), Node.js + TypeScript (ядро), `@opencode-ai/sdk` + OpenCode Server (рантайм), SQLite (хранение)**.

Все подтвержденные документацией факты собраны. Основные неопределённости: отсутствие установленного OpenCode в среде, неопознанная точная версия SDK, необходимость экспериментальной проверки упаковки Node.js в Tauri и выбора библиотеки SQLite.

**Отчёт подготовлен и ожидает одобрения пользователя. Реализация не начиналась и не будет начата без явного разрешения.**
