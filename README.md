# AI Learning Coordinator

Десктопное приложение для управления командой AI-агентов на базе OpenCode.

## Стек

- **Tauri 2** — desktop framework (Rust)
- **React + TypeScript** — UI
- **@opencode-ai/sdk** — клиент OpenCode API
- **sql.js** — локальная база данных SQLite
- **Zustand** — управление состоянием

## Требования

- Node.js v18+
- Rust + cargo (для сборки Tauri)
- OpenCode v2.4.3 (установлен в системе)

## Быстрый старт

### 1. Установка зависимостей

```bash
npm install
```

### 2. Запуск OpenCode сервера

В отдельном терминале:

```bash
# На Windows
set OPENCODE_SERVER_PASSWORD=test123
opencode serve --port 4096 --hostname 127.0.0.1
```

Или без пароля:

```bash
opencode serve --port 4096 --hostname 127.0.0.1
```

### 3. Запуск в режиме разработки

```bash
# Терминал 1 - фронтенд
npm run dev

# Терминал 2 - Tauri приложение
npm run tauri
```

Или одновременно:

```bash
cargo tauri dev
```

### 4. Сборка для Windows

```bash
npm run build
cargo tauri build
```

Результат: `src-tauri/target/release/bundle/msi/` или `nsis/`

## Структура проекта

```
ai-panel/
├── src/                    # React фронтенд
│   ├── App.tsx             # Главный компонент
│   ├── index.css           # Стили
│   ├── main.tsx            # Entry point
│   ├── services/           # Сервисы
│   │   ├── app-data.ts     # Директория данных приложения
│   │   ├── db.ts           # SQLite (sql.js) работа с БД
│   │   └── opencode.ts     # Клиент OpenCode SDK
│   ├── store/              # Zustand стор
│   │   └── useAppStore.ts  # Состояние приложения
│   └── types/
│       └── db.ts           # Типы базы данных
├── src-tauri/              # Tauri бэкенд (Rust)
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── build.rs
│   └── src/
│       ├── main.rs         # Точка входа
│       └── commands.rs     # IPC команды
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
└── ARCHITECTURE_REPORT.md  # Архитектурный отчёт
```

## Статус реализации

### Этап 1: Технический прототип ✅
- [x] Tauri 2 + React + TypeScript скелет
- [x] Node.js runtime проверен (v24.16.0)
- [x] OpenCode CLI v2.4.3 установлен
- [x] `@opencode-ai/sdk` установлен
- [x] Интеграция с OpenCode SDK (подключение, агенты, сессии, сообщения)
- [x] SQLite (sql.js) с полной схемой MVP
- [x] Zustand store для управления состоянием
- [x] Базовый UI: Command Center, Personal Chat, навигация
- [x] Tauri IPC команды для взаимодействия с ядром

### Этап 2: Диалоги ⏳
- [ ] Потоковые ответы (SSE)
- [x] История сессий (базовая)
- [ ] Состояния агентов (онлайн/офлайн)
- [ ] Прерывание выполнения

### Этап 3: AI Council ⏳
- [ ] Несколько участников
- [ ] Отдельные сессии
- [ ] Сбор результатов
- [ ] Общий отчёт

### Этап 4: Coordinator ⏳
- [ ] Постоянный агент Coordinator
- [ ] Декомпозиция задач
- [ ] Назначение исполнителей
- [ ] Запросы подтверждения

### Этап 5: Память ⏳
- [x] SQLite схема (общая база знаний, личная память)
- [ ] Контекст для агентов

### Этап 6: Command Center ⏳
- [x] Базовый вид
- [ ] Граф агентов
- [ ] Мониторинг событий

### Этап 7: Обучение и проекты ⏳
- [ ] Учебные планы
- [ ] Задания
- [ ] Рабочие пространства

## Известные проблемы

1. **Shell-среда Windows** может блокировать выполнение команд через `pwsh.exe`. Если `npm install` не работает, попробуйте запустить терминал от имени администратора.

2. **OpenCode сервер требует аутентификации**. При необходимости установите `OPENCODE_SERVER_PASSWORD` и настройте Basic Auth в клиенте.

3. **sql.js в браузере** работает в памяти. Персистентность в Tauri требует дополнительной настройки доступа к файловой системе.

## Лицензия

MIT
