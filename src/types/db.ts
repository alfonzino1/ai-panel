export type AgentStatus = 'online' | 'offline' | 'busy' | 'error';

export type TaskStatus =
  | 'draft'
  | 'pending'
  | 'assigned'
  | 'running'
  | 'review'
  | 'completed'
  | 'waiting_approval'
  | 'blocked'
  | 'failed'
  | 'cancelled';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export type KnowledgeType = 'fact' | 'assumption' | 'recommendation';

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export type ApprovalResponse = 'once' | 'always' | 'reject';

export type SessionType = 'personal' | 'council' | 'coordinator';

export interface AgentRow {
  id: string;
  name: string;
  description?: string;
  system_instructions?: string;
  model_provider: string;
  model_id: string;
  tools: string; // JSON
  permissions: string; // JSON
  memory_settings: string; // JSON
  status: AgentStatus;
  is_builtin: number;
  created_at: string;
  updated_at: string;
}

export interface AgentMemoryRow {
  id: string;
  agent_id: string;
  key: string;
  value: string;
  source: string;
  project_id?: string;
  task_id?: string;
  session_id?: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeEntryRow {
  id: string;
  title: string;
  content: string;
  type: KnowledgeType;
  source: string;
  project_id?: string;
  task_id?: string;
  session_id?: string;
  is_outdated: number;
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  id: string;
  agent_id: string;
  title?: string;
  type: SessionType;
  status: string;
  opencode_session_id?: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface ConversationRow {
  id: string;
  session_id: string;
  title?: string;
  created_at: string;
}

export interface MessageRow {
  id: string;
  session_id: string;
  conversation_id?: string;
  role: MessageRole;
  agent_id?: string;
  content?: string;
  parts?: string; // JSON
  tool_calls?: string; // JSON
  created_at: string;
}

export interface TaskRow {
  id: string;
  title: string;
  description?: string;
  initiator: string;
  assignee_id?: string;
  project_id?: string;
  priority: TaskPriority;
  status: TaskStatus;
  depends_on?: string; // JSON
  due_at?: string;
  created_at: string;
  completed_at?: string;
  results?: string; // JSON
  created_by_agent_id?: string;
}

export interface TaskDependencyRow {
  id: string;
  task_id: string;
  depends_on_task_id: string;
  created_at: string;
}

export interface TaskRunRow {
  id: string;
  task_id: string;
  agent_id: string;
  session_id: string;
  status: string;
  started_at: string;
  finished_at?: string;
  output?: string; // JSON
  error?: string;
}

export interface EventRow {
  id: string;
  type: string;
  source: string;
  payload: string; // JSON
  timestamp: string;
}

export interface ProjectRow {
  id: string;
  name: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

export interface LearningPlanRow {
  id: string;
  title: string;
  description?: string;
  project_id?: string;
  created_at: string;
}

export interface LearningModuleRow {
  id: string;
  plan_id: string;
  title: string;
  order_index: number;
  created_at: string;
}

export interface LearningAssignmentRow {
  id: string;
  module_id: string;
  agent_id: string;
  status: string;
  assigned_at: string;
}

export interface ApprovalRow {
  id: string;
  initiator: string;
  agent_id: string;
  action: string;
  target_resource: string;
  consequences?: string;
  status: ApprovalStatus;
  requested_at: string;
  resolved_at?: string;
  resolved_by?: string;
  response?: ApprovalResponse;
}

export interface SettingsRow {
  key: string;
  value: string;
  agent_id?: string;
  updated_at: string;
}
