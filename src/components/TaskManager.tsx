import { useState, useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';

/* ============================================================
   Диалог подтверждения действия (Approval Dialog)
   ============================================================ */

export function ApprovalDialog({
  approval,
  onRespond,
  onClose,
}: {
  approval: any;
  onRespond: (response: 'once' | 'always' | 'reject') => void;
  onClose: () => void;
}) {
  return (
    <div className="approval-dialog-overlay">
      <div className="approval-dialog">
        <div className="approval-dialog-header">
          <h3>Запрос на подтверждение действия</h3>
          <span className="approval-status pending">Ожидает решения</span>
        </div>
        <div className="approval-dialog-body">
          <div className="approval-field">
            <strong>Инициатор:</strong> {approval.initiator}
          </div>
          <div className="approval-field">
            <strong>Агент:</strong> {approval.agentId}
          </div>
          <div className="approval-field">
            <strong>Действие:</strong> {approval.action}
          </div>
          <div className="approval-field">
            <strong>Целевой ресурс:</strong> {approval.targetResource}
          </div>
          <div className="approval-field">
            <strong>Возможные последствия:</strong> {approval.consequences}
          </div>
          <div className="approval-field">
            <strong>Запрошено:</strong> {new Date(approval.requestedAt).toLocaleString('ru-RU')}
          </div>
        </div>
        <div className="approval-dialog-actions">
          <button
            className="btn btn-danger"
            onClick={() => { onRespond('reject'); onClose(); }}
          >
            Отклонить
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => { onRespond('once'); onClose(); }}
          >
            Разрешить один раз
          </button>
          <button
            className="btn btn-primary"
            onClick={() => { onRespond('always'); onClose(); }}
          >
            Разрешить всегда
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Страница: Task Manager с Coordinator
   ============================================================ */

export function TaskManager() {
  const {
    coordinatorInitialized,
    coordinatorLoading,
    coordinatorTasks,
    coordinatorApprovals,
    initCoordinator,
    createCoordinatorTask,
    executeCoordinatorTask,
    requestCoordinatorApproval,
    respondToCoordinatorApproval,
    getCoordinatorTaskById,
    coordinatorTaskRequiresApproval,
    connectionState,
  } = useAppStore((s) => ({
    coordinatorInitialized: s.coordinatorInitialized,
    coordinatorLoading: s.coordinatorLoading,
    coordinatorTasks: s.coordinatorTasks,
    coordinatorApprovals: s.coordinatorApprovals,
    initCoordinator: s.initCoordinator,
    createCoordinatorTask: s.createCoordinatorTask,
    executeCoordinatorTask: s.executeCoordinatorTask,
    requestCoordinatorApproval: s.requestCoordinatorApproval,
    respondToCoordinatorApproval: s.respondToCoordinatorApproval,
    getCoordinatorTaskById: s.getCoordinatorTaskById,
    coordinatorTaskRequiresApproval: s.coordinatorTaskRequiresApproval,
    connectionState: s.connectionState,
  }));

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [approvalDialog, setApprovalDialog] = useState<{ approval: any; onRespond: (r: string) => void } | null>(null);
  const [expandedTask, setExpandedTask] = useState<string | null>(null);

  useEffect(() => {
    if (connectionState.status === 'connected' && !coordinatorInitialized && !coordinatorLoading) {
      initCoordinator();
    }
  }, [connectionState.status, coordinatorInitialized, coordinatorLoading, initCoordinator]);

  const handleCreateTask = async () => {
    if (!newTaskTitle.trim()) return;
    await createCoordinatorTask(newTaskTitle, newTaskDescription, newTaskPriority);
    setNewTaskTitle('');
    setNewTaskDescription('');
    setNewTaskPriority('medium');
  };

  const handleExecuteTask = async (taskId: string) => {
    const task = getCoordinatorTaskById(taskId);
    if (!task) return;

    if (coordinatorTaskRequiresApproval(task)) {
      const approval = await requestCoordinatorApproval(
        'user',
        task.subtasks[0]?.assignedTo || 'unknown',
        `Выполнение задачи: ${task.title}`,
        task.description,
        'Это действие может изменить файлы или выполнить команды в системе. Продолжить?'
      );
      if (!approval) return;
      setApprovalDialog({
        approval,
        onRespond: async (response: string) => {
          await respondToCoordinatorApproval(approval.id, response as any);
          setApprovalDialog(null);
          if (response === 'always' || response === 'once') {
            await executeCoordinatorTask(taskId);
          }
        },
      });
    } else {
      await executeCoordinatorTask(taskId);
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'ok';
      case 'running': return 'connecting';
      case 'failed': return 'error';
      case 'waiting_approval': return 'warning';
      default: return 'secondary';
    }
  };

  if (connectionState.status !== 'connected') {
    return (
      <div className="page">
        <div className="page-header">
          <h1>Task Manager</h1>
          <p>Управление задачами и автономная координация</p>
        </div>
        <div className="empty-state">
          <h2>Подключитесь к OpenCode</h2>
          <p>Coordinator требует подключения к OpenCode серверу.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page task-manager">
      <div className="page-header">
        <h1>Task Manager</h1>
        <p>Автономная координация задач через Coordinator</p>
      </div>

      {coordinatorLoading && (
        <div className="empty-state">
          <div className="message loading">Инициализация Coordinator...</div>
        </div>
      )}

      {!coordinatorInitialized && !coordinatorLoading && (
        <div className="empty-state">
          <button className="btn btn-primary" onClick={initCoordinator}>
            Инициализировать Coordinator
          </button>
        </div>
      )}

      {coordinatorInitialized && (
        <>
          <div className="task-create-section">
            <h3>Создать новую задачу</h3>
            <form onSubmit={(e) => { e.preventDefault(); handleCreateTask(); }} className="task-create-form">
              <div className="form-row">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Название задачи"
                  className="input"
                  required
                />
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as any)}
                  className="select-agent"
                >
                  <option value="low">Низкий</option>
                  <option value="medium">Средний</option>
                  <option value="high">Высокий</option>
                  <option value="critical">Критический</option>
                </select>
                <button type="submit" className="btn btn-primary">
                  Создать
                </button>
              </div>
              <textarea
                value={newTaskDescription}
                onChange={(e) => setNewTaskDescription(e.target.value)}
                placeholder="Описание задачи (Coordinator автоматически разобьёт её на подзадачи)"
                className="input topic-textarea"
                rows={3}
              />
            </form>
          </div>

          <div className="task-list-section">
            <h3>Задачи ({coordinatorTasks.length})</h3>
            <div className="task-list">
              {coordinatorTasks.length === 0 && (
                <div className="empty-state small">Нет задач. Создайте первую задачу выше.</div>
              )}
              {coordinatorTasks.map((task) => (
                <div
                  key={task.id}
                  className={`task-card status-${task.status} ${expandedTask === task.id ? 'expanded' : ''}`}
                >
                  <div className="task-card-header" onClick={() => setExpandedTask(expandedTask === task.id ? null : task.id)}>
                    <div className="task-card-title">{task.title}</div>
                    <span className={`task-badge status-${statusColor(task.status)}`}>{task.status}</span>
                    <span className={`task-badge priority-${task.priority}`}>{task.priority}</span>
                  </div>
                  <div className="task-card-description">{task.description}</div>
                  <div className="task-card-meta">
                    <span>Тип: {task.type}</span>
                    <span>Создан: {new Date(task.createdAt).toLocaleDateString('ru-RU')}</span>
                    {task.completedAt && <span>Завершен: {new Date(task.completedAt).toLocaleDateString('ru-RU')}</span>}
                  </div>

                  {expandedTask === task.id && (
                    <div className="task-card-subtasks">
                      <h4>Подзадачи</h4>
                      {task.subtasks.map((sub: any) => (
                        <div key={sub.id} className={`subtask-item status-${sub.status}`}>
                          <div className="subtask-info">
                            <strong>{sub.title}</strong>
                            <span className="subtask-agent">Агент: {sub.assignedTo || 'не назначен'}</span>
                          </div>
                          <span className={`subtask-badge status-${sub.status}`}>{sub.status}</span>
                          {sub.result && (
                            <div className="subtask-result">
                              <strong>Результат:</strong> {sub.result.substring(0, 200)}...
                            </div>
                          )}
                          {sub.error && (
                            <div className="subtask-error">
                              <strong>Ошибка:</strong> {sub.error}
                            </div>
                          )}
                        </div>
                      ))}
                      <div className="task-actions">
                        <button
                          className="btn btn-primary"
                          onClick={() => handleExecuteTask(task.id)}
                          disabled={task.status === 'running' || task.status === 'completed'}
                        >
                          {task.status === 'running' ? 'Выполняется...' : task.status === 'completed' ? 'Завершено' : 'Выполнить'}
                        </button>
                        {task.result && (
                          <div className="task-result">
                            <strong>Итоговый результат:</strong> {task.result}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {coordinatorApprovals.length > 0 && (
            <div className="approvals-section">
              <h3>Запросы на подтверждение ({coordinatorApprovals.filter((a: any) => a.status === 'pending').length})</h3>
              <div className="approval-list">
                {coordinatorApprovals.map((approval: any) => (
                  <div key={approval.id} className={`approval-item status-${approval.status}`}>
                    <div className="approval-info">
                      <strong>{approval.action}</strong>
                      <div className="approval-details">
                        {approval.agentId} → {approval.targetResource}
                      </div>
                      <div className="approval-consequences">{approval.consequences}</div>
                    </div>
                    <span className={`approval-badge status-${approval.status}`}>{approval.status}</span>
                    {approval.status === 'pending' && (
                      <div className="approval-actions">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            respondToCoordinatorApproval(approval.id, 'once');
                          }}
                        >
                          Разрешить 1 раз
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            respondToCoordinatorApproval(approval.id, 'always');
                          }}
                        >
                          Разрешить всегда
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            respondToCoordinatorApproval(approval.id, 'reject');
                          }}
                        >
                          Отклонить
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {approvalDialog && (
        <ApprovalDialog
          approval={approvalDialog.approval}
          onRespond={(response) => approvalDialog.onRespond(response as any)}
          onClose={() => setApprovalDialog(null)}
        />
      )}
    </div>
  );
}


