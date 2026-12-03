import { useState } from 'react';
import { useAppStore } from '../store/useAppStore';

/* ============================================================
   Страница: Settings & Permissions
   ============================================================ */

export function SettingsPermissions() {
  const { connectionState, connect } = useAppStore((s) => ({
    connectionState: s.connectionState,
    connect: s.connect,
  }));
  const [openCodePassword, setOpenCodePassword] = useState('');

  return (
    <div className="page settings-permissions">
      <div className="page-header">
        <h1>Settings & Permissions</h1>
        <p>Настройки и управление разрешениями</p>
      </div>

      <div className="settings-section">
        <h3>Подключение к OpenCode</h3>
        <div className="setting-item">
          <label>Статус сервера:</label>
          <span className={`setting-value ${connectionState.status === 'connected' ? 'ok' : 'error'}`}>
            {connectionState.status === 'connected' ? 'Подключён' : 'Не подключён'}
          </span>
        </div>
        <div className="setting-item">
          <label>Версия:</label>
          <span className="setting-value">
            {connectionState.status === 'connected' && 'version' in connectionState
              ? connectionState.version
              : '—'}
          </span>
        </div>
        <div className="setting-item">
          <label>Пароль сервера (OPENCODE_SERVER_PASSWORD):</label>
          <input
            type="password"
            value={openCodePassword}
            onChange={(e) => setOpenCodePassword(e.target.value)}
            placeholder="Введите пароль для OpenCode сервера"
            className="input"
          />
          <button className="btn btn-primary" onClick={connect}>
            Подключиться
          </button>
          <p className="setting-hint">
            Установите переменную окружения OPENCODE_SERVER_PASSWORD при запуске
            `opencode serve`, затем введите её здесь для аутентификации.
          </p>
        </div>
      </div>

      <div className="settings-section">
        <h3>Уровни разрешений</h3>
        <div className="permission-levels">
          <div className="permission-level allow">
            <h4>✅ Без подтверждения</h4>
            <ul>
              <li>Чтение разрешённого контекста</li>
              <li>Анализ и подготовка планов</li>
              <li>Ответы пользователю</li>
              <li>Внутренние обсуждения агентов</li>
              <li>Запись разрешённых рабочих заметок</li>
            </ul>
          </div>
          <div className="permission-level ask">
            <h4>⚠️ С подтверждением</h4>
            <ul>
              <li>Изменение пользовательских файлов</li>
              <li>Установка зависимостей</li>
              <li>Запуск потенциально опасных команд</li>
              <li>Изменение системных настроек</li>
              <li>Удаление данных</li>
              <li>Миграции и операции с базами</li>
              <li>Публикация и развёртывание проектов</li>
              <li>Отправка конфиденциальной информации внешним сервисам</li>
            </ul>
          </div>
          <div className="permission-level deny">
            <h4>🚫 Запрещено без отдельного разрешения</h4>
            <ul>
              <li>Удаление Docker volumes</li>
              <li>Изменение существующих проектов пользователя</li>
              <li>Уничтожение данных</li>
              <li>Раскрытие API-ключей, токенов и паролей</li>
              <li>Выполнение необратимых операций</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <h3>Безопасность</h3>
        <div className="setting-item">
          <label>Защита секретов:</label>
          <span className="setting-value ok">Активна</span>
          <p className="setting-hint">
            API-ключи и токены не хранятся в исходном коде. Используются переменные окружения.
          </p>
        </div>
        <div className="setting-item">
          <label>Локальное хранение:</label>
          <span className="setting-value ok">SQLite</span>
          <p className="setting-hint">
            Все данные хранятся локально в базе данных приложения. Внутренняя база OpenCode не дублируется.
          </p>
        </div>
      </div>
    </div>
  );
}
