/**
 * Сервис Coordinator — автономный координатор задач.
 * Реализует декомпозицию, маршрутизацию, отслеживание выполнения и управление подтверждениями.
 */

import {
  connectToOpenCode,
  listAgents,
  createSession,
  sendMessage,
  respondToPermission,
  type OpenCodeConnectionState,
} from './opencode';
import type { AgentRow } from '../types/db';

/* ============================================================
   Типы Coordinator
   ============================================================ */

export type TaskType = 'research' | 'development' | 'architecture' | 'teaching' | 'review' | 'general';

export type TaskDependency = {
  taskId: string;
  dependsOn: string[];
};

export type SubTask = {
  id: string;
  title: string;
  description: string;
  type: TaskType;
  assignedTo: string; // agentId
  status: 'pending' | 'assigned' | 'running' | 'completed' | 'failed' | 'cancelled';
  result?: string;
  error?: string;
};

export type CoordinatorTask = {
  id: string;
  title: string;
  description: string;
  type: TaskType;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'draft' | 'pending' | 'assigned' | 'running' | 'review' | 'completed' | 'waiting_approval' | 'blocked' | 'failed' | 'cancelled';
  subtasks: SubTask[];
  createdAt: string;
  completedAt?: string;
  result?: string;
  requiresApproval: boolean;
  approvalId?: string;
};

export type ApprovalRequest = {
  id: string;
  initiator: string;
  agentId: string;
  action: string;
  targetResource: string;
  consequences: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  requestedAt: string;
  resolvedAt?: string;
  response?: 'once' | 'always' | 'reject';
};

/* ============================================================
   Состояние Coordinator
   ============================================================ */

let coordinatorSessionId: string | null = null;

let tasks: CoordinatorTask[] = [];
let approvals: ApprovalRequest[] = [];
let agents: AgentRow[] = [];

let taskListeners: Array<(tasks: CoordinatorTask[]) => void> = [];
let approvalListeners: Array<(approvals: ApprovalRequest[]) => void> = [];

function notifyTaskListeners() {
  taskListeners.forEach((l) => l([...tasks]));
}

function notifyApprovalListeners() {
  approvalListeners.forEach((l) => l([...approvals]));
}

export function onTasksChange(listener: (tasks: CoordinatorTask[]) => void) {
  taskListeners.push(listener);
  return () => { taskListeners = taskListeners.filter((l) => l !== listener); };
}

export function onApprovalsChange(listener: (approvals: ApprovalRequest[]) => void) {
  approvalListeners.push(listener);
  return () => { approvalListeners = approvalListeners.filter((l) => l !== listener); };
}

/* ============================================================
   Инициализация Coordinator
   ============================================================ */

export async function initCoordinator(): Promise<boolean> {
  try {
    // Проверяем подключение к OpenCode
    const state = await checkOpenCodeHealth();
    if (state.status !== 'connected') {
      await connectToOpenCode();
    }

    // Загружаем агентов
    agents = await loadAvailableAgents();

    // Создаём постоянную сессию Coordinator
    coordinatorSessionId = await createCoordinatorSession();

    return true;
  } catch (error) {
    console.error('Ошибка инициализации Coordinator:', error);
    return false;
  }
}

async function checkOpenCodeHealth(): Promise<OpenCodeConnectionState> {
  // Используем глобальное состояние подключения
  const { getConnectionState } = await import('./opencode');
  return getConnectionState();
}

async function loadAvailableAgents(): Promise<AgentRow[]> {
  try {
    const openCodeAgents = await listAgents();
    return openCodeAgents.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      system_instructions: a.system_instructions,
      model_provider: a.model_provider,
      model_id: a.model_id,
      tools: typeof a.tools === 'string' ? a.tools : JSON.stringify(a.tools),
      permissions: typeof a.permissions === 'string' ? a.permissions : JSON.stringify(a.permissions),
      memory_settings: typeof a.memory_settings === 'string' ? a.memory_settings : JSON.stringify(a.memory_settings),
      status: (a.status || 'online') as AgentRow['status'],
      is_builtin: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));
  } catch (error) {
    console.error('Ошибка загрузки агентов:', error);
    return [];
  }
}

async function createCoordinatorSession(): Promise<string> {
  // Ищем агента Coordinator в списке
  const coordinatorAgent = agents.find((a) => a.name.toLowerCase().includes('coordinator'));
  const agentId = coordinatorAgent?.id || agents[0]?.id;

  if (!agentId) {
    throw new Error('Нет доступных агентов для создания сессии Coordinator');
  }

  const session = await createSession(agentId, 'Coordinator — постоянная сессия');
  return session.id;
}

/* ============================================================
   Управление задачами
   ============================================================ */

export function getTasks(): CoordinatorTask[] {
  return [...tasks];
}

export function getApprovals(): ApprovalRequest[] {
  return [...approvals];
}

export function getAgents(): AgentRow[] {
  return [...agents];
}

/**
 * Определяет тип задачи на основе описания.
 */
function detectTaskType(description: string): TaskType {
  const lower = description.toLowerCase();
  if (lower.includes('архитек') || lower.includes('дизайн') || lower.includes('структур')) return 'architecture';
  if (lower.includes('разработ') || lower.includes('код') || lower.includes('реализац') || lower.includes('фик')) return 'development';
  if (lower.includes('исследов') || lower.includes('сбор информ') || lower.includes('анализ')) return 'research';
  if (lower.includes('обуч') || lower.includes('урок') || lower.includes('объясн') || lower.includes('научи')) return 'teaching';
  if (lower.includes('провер') || lower.includes('ревью') || lower.includes('audit')) return 'review';
  return 'general';
}

/**
 * Определяет подходящего агента для типа задачи.
 */
function selectAgentForTask(type: TaskType): string | undefined {
  const typeToAgent: Record<TaskType, string[]> = {
    architecture: ['architect'],
    development: ['developer'],
    research: ['researcher'],
    teaching: ['teacher', 'mentor'],
    review: ['reviewer'],
    general: ['coordinator'],
  };

  const preferredNames = typeToAgent[type];
  if (!preferredNames) return undefined;

  const agent = agents.find((a) =>
    preferredNames.some((name) => a.name.toLowerCase().includes(name))
  );
  return agent?.id;
}

/**
 * Создаёт новую задачу с декомпозицией на подзадачи.
 */
export async function createCoordinatorTask(
  title: string,
  description: string,
  priority: 'low' | 'medium' | 'high' | 'critical' = 'medium'
): Promise<CoordinatorTask> {
  const type = detectTaskType(description);
  const id = `task_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  // Декомпозиция на подзадачи
  const subtasks = decomposeTask(title, description, type);

  const task: CoordinatorTask = {
    id,
    title,
    description,
    type,
    priority,
    status: 'draft',
    subtasks,
    createdAt: new Date().toISOString(),
    requiresApproval: false,
  };

  tasks.push(task);
  notifyTaskListeners();

  return task;
}

/**
 * Декомпозиция задачи на подзадачи.
 */
function decomposeTask(title: string, description: string, type: TaskType): SubTask[] {
  const subtasks: SubTask[] = [];

  switch (type) {
    case 'architecture':
      subtasks.push(
        {
          id: `sub_${Date.now()}_1`,
          title: 'Анализ требований',
          description: `Анализировать требования для: ${title}`,
          type: 'research',
          assignedTo: selectAgentForTask('research') || '',
          status: 'pending',
        },
        {
          id: `sub_${Date.now()}_2`,
          title: 'Проектирование архитектуры',
          description: `Разработать архитектурное решение: ${description}`,
          type: 'architecture',
          assignedTo: selectAgentForTask('architecture') || '',
          status: 'pending',
        },
        {
          id: `sub_${Date.now()}_3`,
          title: 'Ревью архитектуры',
          description: 'Проверить архитектурное решение на соответствие требованиям',
          type: 'review',
          assignedTo: selectAgentForTask('review') || '',
          status: 'pending',
        }
      );
      break;

    case 'development':
      subtasks.push(
        {
          id: `sub_${Date.now()}_1`,
          title: 'Планирование разработки',
          description: `Спланировать разработку: ${title}`,
          type: 'general',
          assignedTo: selectAgentForTask('general') || '',
          status: 'pending',
        },
        {
          id: `sub_${Date.now()}_2`,
          title: 'Реализация кода',
          description: `Написать код: ${description}`,
          type: 'development',
          assignedTo: selectAgentForTask('development') || '',
          status: 'pending',
        },
        {
          id: `sub_${Date.now()}_3`,
          title: 'Ревью кода',
          description: 'Проверить качество и безопасность кода',
          type: 'review',
          assignedTo: selectAgentForTask('review') || '',
          status: 'pending',
        }
      );
      break;

    case 'research':
      subtasks.push(
        {
          id: `sub_${Date.now()}_1`,
          title: 'Сбор информации',
          description: `Исследовать: ${description}`,
          type: 'research',
          assignedTo: selectAgentForTask('research') || '',
          status: 'pending',
        },
        {
          id: `sub_${Date.now()}_2`,
          title: 'Анализ результатов',
          description: 'Проанализировать собранную информацию',
          type: 'general',
          assignedTo: selectAgentForTask('general') || '',
          status: 'pending',
        }
      );
      break;

    case 'teaching':
      subtasks.push(
        {
          id: `sub_${Date.now()}_1`,
          title: 'Подготовка материала',
          description: `Подготовить учебный материал: ${title}`,
          type: 'teaching',
          assignedTo: selectAgentForTask('teaching') || '',
          status: 'pending',
        },
        {
          id: `sub_${Date.now()}_2`,
          title: 'Создание заданий',
          description: 'Разработать практические задания',
          type: 'teaching',
          assignedTo: selectAgentForTask('teaching') || '',
          status: 'pending',
        }
      );
      break;

    case 'review':
      subtasks.push(
        {
          id: `sub_${Date.now()}_1`,
          title: 'Проведение ревью',
          description: `Провести ревью: ${description}`,
          type: 'review',
          assignedTo: selectAgentForTask('review') || '',
          status: 'pending',
        }
      );
      break;

    default:
      subtasks.push(
        {
          id: `sub_${Date.now()}_1`,
          title: 'Выполнение задачи',
          description,
          type: 'general',
          assignedTo: selectAgentForTask('general') || '',
          status: 'pending',
        }
      );
  }

  return subtasks;
}

/**
 * Начинает выполнение задачи (назначает исполнителей и запускает подзадачи).
 */
export async function executeTask(taskId: string): Promise<boolean> {
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return false;

  task.status = 'running';
  notifyTaskListeners();

  try {
    // Выполняем подзадачи последовательно (с учётом зависимостей)
    for (const subtask of task.subtasks) {
      subtask.status = 'running';
      notifyTaskListeners();

      try {
        // Отправляем запрос агенту через Coordinator сессию
        if (coordinatorSessionId && subtask.assignedTo) {
          const result = await sendMessage(coordinatorSessionId, [
            {
              type: 'text',
              text: `Выполни подзадачу: "${subtask.title}". Описание: ${subtask.description}. Агент исполнитель: ${subtask.assignedTo}.`,
            },
          ]);

          subtask.result = result.parts
            .map((p: any) => (p.type === 'text' ? p.text : ''))
            .join('');
          subtask.status = 'completed';
        } else {
          subtask.status = 'failed';
          subtask.error = 'Не удалось подключиться к Coordinator сессии';
        }
      } catch (error) {
        subtask.status = 'failed';
        subtask.error = error instanceof Error ? error.message : String(error);
      }

      notifyTaskListeners();
    }

    // Проверяем, все ли подзадачи завершены
    const allCompleted = task.subtasks.every((s) => s.status === 'completed');
    const anyFailed = task.subtasks.some((s) => s.status === 'failed');

    if (allCompleted) {
      task.status = 'review';
      task.result = task.subtasks
        .map((s) => `## ${s.title}\n${s.result || ''}`)
        .join('\n\n');
    } else if (anyFailed) {
      task.status = 'failed';
    }

    notifyTaskListeners();
    return true;
  } catch (error) {
    task.status = 'failed';
    notifyTaskListeners();
    return false;
  }
}

/**
 * Запрашивает подтверждение для опасного действия.
 */
export async function requestApproval(
  initiator: string,
  agentId: string,
  action: string,
  targetResource: string,
  consequences: string
): Promise<ApprovalRequest> {
  const approval: ApprovalRequest = {
    id: `approval_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    initiator,
    agentId,
    action,
    targetResource,
    consequences,
    status: 'pending',
    requestedAt: new Date().toISOString(),
  };

  approvals.push(approval);
  notifyApprovalListeners();

  return approval;
}

/**
 * Отвечает на запрос подтверждения.
 */
export async function respondToApprovalRequest(
  approvalId: string,
  response: 'once' | 'always' | 'reject'
): Promise<boolean> {
  const approval = approvals.find((a) => a.id === approvalId);
  if (!approval) return false;

  approval.status = response === 'reject' ? 'rejected' : 'approved';
  approval.response = response;
  approval.resolvedAt = new Date().toISOString();

  notifyApprovalListeners();

  // Пересылаем ответ в OpenCode если есть permissionID
  try {
    await respondToPermission(approvalId, response);
  } catch {
    // Игнорируем ошибки SDK ответа — локальное состояние уже обновлено
  }

  return true;
}

/**
 * Получает задачу по ID.
 */
export function getTaskById(taskId: string): CoordinatorTask | undefined {
  return tasks.find((t) => t.id === taskId);
}

/**
 * Получает запрос подтверждения по ID.
 */
export function getApprovalById(approvalId: string): ApprovalRequest | undefined {
  return approvals.find((a) => a.id === approvalId);
}

/**
 * Проверяет, требует ли задачу подтверждения.
 */
export function taskRequiresApproval(task: CoordinatorTask): boolean {
  const dangerousKeywords = [
    'удалить', 'установ', 'запуск', 'систем', 'база', 'миграц',
    'опубликов', 'развёртыв', 'конфиденциальн', 'api-ключ', 'токен',
    'docker', 'volume', 'уничтож',
  ];
  const text = (task.title + ' ' + task.description).toLowerCase();
  return dangerousKeywords.some((kw) => text.includes(kw));
}
