import { create } from 'zustand';
import { persist, devtools } from 'zustand/middleware';
import {
  connectToOpenCode,
  getConnectionState,
  listAgents,
  createSession,
  listSessions,
  getSessionMessages,
  sendMessage,
  abortSession,
  streamMessage,
  subscribeToEvents,
  type OpenCodeAgent,
  type OpenCodeSession,
} from '../services/opencode';
import {
  initCoordinator,
  getTasks,
  getApprovals,
  getAgents,
  createCoordinatorTask,
  executeTask,
  requestApproval,
  respondToApprovalRequest,
  getTaskById,
  getApprovalById,
  taskRequiresApproval,
  onTasksChange,
  onApprovalsChange,
  type CoordinatorTask,
  type ApprovalRequest,
} from '../services/coordinator';
import type { TaskRow, MessageRow, ApprovalRow, AgentRow } from '../types/db';

type Agent = OpenCodeAgent;
type Session = OpenCodeSession;

export type AppEvent = {
  id: string;
  type: string;
  source: string;
  payload: any;
  timestamp: string;
};

export type StreamChunk = {
  type: 'text' | 'tool_call' | 'error';
  content?: string;
  toolCall?: any;
};

interface AppState {
  connectionState: ReturnType<typeof getConnectionState>;
  isConnecting: boolean;
  connectError: string | null;

  agents: Agent[];
  selectedAgentId: string | null;
  agentsLoading: boolean;

  sessions: Session[];
  activeSessionId: string | null;
  sessionsLoading: boolean;

  messages: MessageRow[];
  messagesLoading: boolean;
  isStreaming: boolean;
  streamController: AbortController | null;

  councilSessions: Map<string, Session>;
  councilMessages: Map<string, MessageRow[]>;
  councilActive: boolean;
  councilResults: Map<string, { content: string; parts: any[]; error?: string }>;
  councilLoading: boolean;

  tasks: TaskRow[];
  tasksLoading: boolean;

  events: AppEvent[];
  eventsLoading: boolean;

  approvals: ApprovalRow[];
  approvalsLoading: boolean;

  coordinatorTasks: CoordinatorTask[];
  coordinatorApprovals: ApprovalRequest[];
  coordinatorAgents: AgentRow[];
  coordinatorInitialized: boolean;
  coordinatorLoading: boolean;

  connect: () => Promise<void>;
  disconnect: () => void;
  loadAgents: () => Promise<void>;
  selectAgent: (id: string | null) => void;
  loadSessions: () => Promise<void>;
  createSession: (agentId: string, title: string) => Promise<Session | null>;
  setActiveSession: (id: string | null) => void;
  loadMessages: (sessionId: string) => Promise<void>;
  sendMessage: (sessionId: string, text: string) => Promise<void>;
  sendMessageStream: (
    sessionId: string,
    text: string,
    onChunk: (chunk: StreamChunk) => void,
    onComplete: () => void,
    onError: (error: Error) => void
  ) => void;
  abortCurrentSession: () => Promise<void>;
  abortCurrentStream: () => void;
  loadTasks: () => Promise<void>;
  loadEvents: () => Promise<void>;
  loadApprovals: () => Promise<void>;
  respondToApproval: (id: string, response: 'once' | 'always' | 'reject') => Promise<void>;
  addEvent: (event: Omit<AppEvent, 'id' | 'timestamp'>) => void;
  subscribeToOpenCodeEvents: () => void;

  initCoordinator: () => Promise<void>;
  createCoordinatorTask: (title: string, description: string, priority?: 'low' | 'medium' | 'high' | 'critical') => Promise<CoordinatorTask | void>;
  executeCoordinatorTask: (taskId: string) => Promise<boolean>;
  requestCoordinatorApproval: (initiator: string, agentId: string, action: string, targetResource: string, consequences: string) => Promise<ApprovalRequest | void>;
  respondToCoordinatorApproval: (approvalId: string, response: 'once' | 'always' | 'reject') => Promise<boolean>;
  getCoordinatorTaskById: (taskId: string) => CoordinatorTask | undefined;
  getCoordinatorApprovalById: (approvalId: string) => ApprovalRequest | undefined;
  coordinatorTaskRequiresApproval: (task: CoordinatorTask) => boolean;
}

export const useAppStore = create<AppState>()(
  devtools(
    persist(
      (set, get) => ({
        connectionState: { status: 'disconnected' },
        isConnecting: false,
        connectError: null,
        agents: [],
        selectedAgentId: null,
        agentsLoading: false,
        sessions: [],
        activeSessionId: null,
        sessionsLoading: false,
        messages: [],
        messagesLoading: false,
        isStreaming: false,
        streamController: null,
        councilSessions: new Map(),
        councilMessages: new Map(),
        councilActive: false,
        councilResults: new Map(),
        councilLoading: false,
        tasks: [],
        tasksLoading: false,
        events: [],
        eventsLoading: false,
        approvals: [],
        approvalsLoading: false,
        coordinatorTasks: [],
        coordinatorApprovals: [],
        coordinatorAgents: [],
        coordinatorInitialized: false,
        coordinatorLoading: false,

        connect: async () => {
          set({ isConnecting: true, connectError: null });
          try {
            await connectToOpenCode();
            set({ connectionState: getConnectionState(), isConnecting: false });
            if (get().connectionState.status === 'connected') {
              await get().loadAgents();
              await get().loadSessions();
              get().subscribeToOpenCodeEvents();
            }
          } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            set({ connectError: msg, isConnecting: false });
          }
        },

        disconnect: () => {
          set({
            connectionState: { status: 'disconnected' },
            agents: [],
            sessions: [],
            messages: [],
            activeSessionId: null,
          });
        },

        loadAgents: async () => {
          set({ agentsLoading: true });
          try {
            const agents = await listAgents();
            set({ agents, agentsLoading: false });
          } catch (error) {
            console.error('Ошибка загрузки агентов:', error);
            set({ agentsLoading: false });
          }
        },

        selectAgent: (id: string | null) => {
          set({ selectedAgentId: id });
        },

        loadSessions: async () => {
          set({ sessionsLoading: true });
          try {
            const sessions = await listSessions();
            set({ sessions, sessionsLoading: false });
          } catch (error) {
            console.error('Ошибка загрузки сессий:', error);
            set({ sessionsLoading: false });
          }
        },

        createSession: async (agentId: string, title: string) => {
          try {
            const session = await createSession(agentId, title);
            set((state) => ({
              sessions: [session, ...state.sessions],
              activeSessionId: session.id,
            }));
            return session;
          } catch (error) {
            console.error('Ошибка создания сессии:', error);
            return null;
          }
        },

        setActiveSession: (id: string | null) => {
          set({ activeSessionId: id });
        },

        loadMessages: async (sessionId: string) => {
          set({ messagesLoading: true });
          try {
            const messages = await getSessionMessages(sessionId);
            const formatted: MessageRow[] = messages.map((m) => ({
              id: `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`,
              session_id: sessionId,
              conversation_id: undefined,
              role: (m.info.role || 'assistant') as MessageRow['role'],
              agent_id: undefined,
              content: m.parts
                .map((p: any) => (p.type === 'text' ? p.text : ''))
                .join(''),
              parts: JSON.stringify(m.parts),
              tool_calls: undefined,
              created_at: new Date().toISOString(),
            }));
            set({ messages: formatted, messagesLoading: false });
          } catch (error) {
            console.error('Ошибка загрузки сообщений:', error);
            set({ messagesLoading: false });
          }
        },

        sendMessage: async (sessionId: string, text: string) => {
          try {
            const result = await sendMessage(sessionId, [
              { type: 'text', text },
            ]);
            set((state) => ({
              messages: [
                ...state.messages,
                {
                  id: `msg_${Date.now()}`,
                  session_id: sessionId,
                  role: 'assistant',
                  content: result.parts
                    .map((p: any) => (p.type === 'text' ? p.text : ''))
                    .join(''),
                  parts: JSON.stringify(result.parts),
                  created_at: new Date().toISOString(),
                } as unknown as MessageRow,
              ],
            }));
          } catch (error) {
            console.error('Ошибка отправки сообщения:', error);
            throw error;
          }
        },

        sendMessageStream: (
          sessionId: string,
          text: string,
          onChunk: (chunk: StreamChunk) => void,
          onComplete: () => void,
          onError: (error: Error) => void
        ) => {
          get().abortCurrentStream();
          set({ isStreaming: true });

          const controller = streamMessage(
            sessionId,
            [{ type: 'text', text }],
            {
              onChunk: (chunk) => {
                onChunk(chunk as StreamChunk);
              },
              onComplete: async (result) => {
                const content = result.parts
                  .map((p: any) => (p.type === 'text' ? p.text : ''))
                  .join('');
                set((state) => ({
                  messages: [
                    ...state.messages,
                    {
                      id: `msg_${Date.now()}`,
                      session_id: sessionId,
                      role: 'assistant',
                      content,
                      parts: JSON.stringify(result.parts),
                      created_at: new Date().toISOString(),
                    } as unknown as MessageRow,
                  ],
                  isStreaming: false,
                  streamController: null,
                }));
                onComplete();
              },
              onError: (error) => {
                set({ isStreaming: false, streamController: null });
                onError(error);
              },
            }
          );

          set({ streamController: controller });
        },

        startCouncil: async (agentIds: string[], topic: string) => {
          set({ councilActive: true, councilLoading: true, councilResults: new Map(), councilMessages: new Map() });

          try {
            const sessions = await Promise.all(
              agentIds.map((agentId) =>
                createSession(agentId, `AI Council: ${topic.substring(0, 50)}`)
              )
            );

            const sessionMap = new Map<string, Session>();
            agentIds.forEach((agentId, index) => {
              sessionMap.set(agentId, sessions[index]);
            });

            set({ councilSessions: sessionMap });

            const initialMessages = new Map<string, MessageRow[]>();
            agentIds.forEach((agentId) => {
              initialMessages.set(agentId, []);
            });
            set({ councilMessages: initialMessages });

            const results = new Map<string, { content: string; parts: any[]; error?: string }>();

            await Promise.all(
              agentIds.map(async (agentId) => {
                const session = sessionMap.get(agentId)!;
                const sid = session.id;

                return new Promise<void>((resolve, reject) => {
                  streamMessage(
                    sid,
                    [{ type: 'text', text: topic }],
                    {
                      onChunk: (chunk) => {
                        if (chunk.type === 'text' && chunk.content) {
                          set((state) => {
                            const msgs = [...(state.councilMessages.get(agentId) || [])];
                            const last = msgs[msgs.length - 1];
                            if (last && last.id === `council_stream_${agentId}`) {
                              last.content = (last.content || '') + (chunk.content || '');
                            } else {
                              msgs.push({
                                id: `council_stream_${agentId}`,
                                session_id: sid,
                                role: 'assistant',
                                content: chunk.content,
                                created_at: new Date().toISOString(),
                              } as unknown as MessageRow);
                            }
                            const newMap = new Map(state.councilMessages);
                            newMap.set(agentId, msgs);
                            return { councilMessages: newMap };
                          });
                        } else if (chunk.type === 'tool_call') {
                          set((state) => {
                            const msgs = [...(state.councilMessages.get(agentId) || [])];
                            msgs.push({
                              id: `council_tool_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                              session_id: sid,
                              role: 'assistant',
                              content: '',
                              parts: JSON.stringify([chunk.toolCall]),
                              created_at: new Date().toISOString(),
                            } as unknown as MessageRow);
                            const newMap = new Map(state.councilMessages);
                            newMap.set(agentId, msgs);
                            return { councilMessages: newMap };
                          });
                        }
                      },
                      onComplete: async (result) => {
                        const content = result.parts
                          .map((p: any) => (p.type === 'text' ? p.text : ''))
                          .join('');
                        results.set(agentId, { content, parts: result.parts });

                        set((state) => {
                          const msgs = [...(state.councilMessages.get(agentId) || [])];
                          const finalIndex = msgs.findIndex(
                            (m) => m.id === `council_stream_${agentId}`
                          );
                          if (finalIndex >= 0) {
                            msgs[finalIndex] = {
                              id: `council_final_${agentId}`,
                              session_id: sid,
                              role: 'assistant',
                              content,
                              parts: JSON.stringify(result.parts),
                              created_at: new Date().toISOString(),
                            } as unknown as MessageRow;
                          }
                          const newMap = new Map(state.councilMessages);
                          newMap.set(agentId, msgs);
                          return { councilMessages: newMap };
                        });

                        resolve();
                      },
                      onError: (error) => {
                        results.set(agentId, {
                          content: '',
                          parts: [],
                          error: error.message,
                        });
                        reject(error);
                      },
                    }
                  );
                });
              })
            );

            set({ councilResults: results, councilLoading: false });
          } catch (error) {
            console.error('Ошибка AI Council:', error);
            set({ councilLoading: false });
          }
        },

        stopCouncil: () => {
          set({
            councilActive: false,
            councilLoading: false,
          });
        },

        abortCurrentStream: () => {
          const { streamController } = get();
          if (streamController) {
            streamController.abort();
          }
          set({ isStreaming: false, streamController: null });
        },

        abortCurrentSession: async () => {
          const { activeSessionId } = get();
          if (!activeSessionId) return;
          try {
            await abortSession(activeSessionId);
          } catch (error) {
            console.error('Ошибка прерывания сессии:', error);
          }
        },

        loadTasks: async () => {
          set({ tasksLoading: true });
          try {
            set({ tasks: [], tasksLoading: false });
          } catch (error) {
            console.error('Ошибка загрузки задач:', error);
            set({ tasksLoading: false });
          }
        },

        loadEvents: async () => {
          set({ eventsLoading: true });
          try {
            set({ events: [], eventsLoading: false });
          } catch (error) {
            console.error('Ошибка загрузки событий:', error);
            set({ eventsLoading: false });
          }
        },

        addEvent: (event) => {
          const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          const timestamp = new Date().toISOString();
          set((state) => ({
            events: [{ ...event, id, timestamp }, ...state.events].slice(0, 500),
          }));
        },

        loadApprovals: async () => {
          set({ approvalsLoading: true });
          try {
            set({ approvals: [], approvalsLoading: false });
          } catch (error) {
            console.error('Ошибка загрузки подтверждений:', error);
            set({ approvalsLoading: false });
          }
        },

        respondToApproval: async (id: string, response: 'once' | 'always' | 'reject') => {
          try {
            set((state) => ({
              approvals: state.approvals.map((a) =>
                a.id === id
                  ? {
                      ...a,
                      status: response === 'reject' ? 'rejected' : 'approved',
                      response,
                    }
                  : a
              ),
              coordinatorApprovals: state.coordinatorApprovals.map((a) =>
                a.id === id
                  ? {
                      ...a,
                      status: response === 'reject' ? 'rejected' : 'approved',
                      response,
                    }
                  : a
              ),
            }));
          } catch (error) {
            console.error('Ошибка ответа на подтверждение:', error);
            throw error;
          }
        },

        initCoordinator: async () => {
          set({ coordinatorLoading: true });
          try {
            const success = await initCoordinator();
            if (success) {
              set({
                coordinatorInitialized: true,
                coordinatorAgents: getAgents(),
                coordinatorTasks: getTasks(),
                coordinatorApprovals: getApprovals(),
                coordinatorLoading: false,
              });

              onTasksChange((newTasks) => {
                set({ coordinatorTasks: newTasks });
              });

              onApprovalsChange((newApprovals) => {
                set({ coordinatorApprovals: newApprovals });
              });
            } else {
              set({ coordinatorLoading: false });
            }
          } catch (error) {
            console.error('Ошибка инициализации Coordinator:', error);
            set({ coordinatorLoading: false });
          }
        },

        createCoordinatorTask: async (title: string, description: string, priority: 'low' | 'medium' | 'high' | 'critical' = 'medium') => {
          try {
            const task = await createCoordinatorTask(title, description, priority);
            set((state) => ({
              coordinatorTasks: [...state.coordinatorTasks, task],
            }));
            return task;
          } catch (error) {
            console.error('Ошибка создания задачи Coordinator:', error);
            throw error;
          }
        },

        executeCoordinatorTask: async (taskId: string) => {
          try {
            const success = await executeTask(taskId);
            if (success) {
              set((state) => ({
                coordinatorTasks: state.coordinatorTasks.map((t) =>
                  t.id === taskId ? { ...getTaskById(taskId)! } : t
                ),
              }));
            }
            return success;
          } catch (error) {
            console.error('Ошибка выполнения задачи Coordinator:', error);
            throw error;
          }
        },

        requestCoordinatorApproval: async (
          initiator: string,
          agentId: string,
          action: string,
          targetResource: string,
          consequences: string
        ) => {
          try {
            const approval = await requestApproval(
              initiator,
              agentId,
              action,
              targetResource,
              consequences
            );
            set((state) => ({
              coordinatorApprovals: [...state.coordinatorApprovals, approval],
            }));
            return approval;
          } catch (error) {
            console.error('Ошибка запроса подтверждения:', error);
            throw error;
          }
        },

        respondToCoordinatorApproval: async (approvalId: string, response: 'once' | 'always' | 'reject') => {
          try {
            const success = await respondToApprovalRequest(approvalId, response);
            if (success) {
              set((state) => ({
                coordinatorApprovals: state.coordinatorApprovals.map((a) =>
                  a.id === approvalId
                    ? {
                        ...a,
                        status: response === 'reject' ? 'rejected' : 'approved',
                        response,
                      }
                    : a
                ),
              }));
            }
            return success;
          } catch (error) {
            console.error('Ошибка ответа на подтверждение Coordinator:', error);
            throw error;
          }
        },

        getCoordinatorTaskById: (taskId: string) => {
          return getTaskById(taskId);
        },

        getCoordinatorApprovalById: (approvalId: string) => {
          return getApprovalById(approvalId);
        },

        coordinatorTaskRequiresApproval: (task: CoordinatorTask) => {
          return taskRequiresApproval(task);
        },

        subscribeToOpenCodeEvents: async () => {
          try {
            const generator = subscribeToEvents();
            (async () => {
              for await (const event of generator) {
                get().addEvent({
                  type: event.type || 'unknown',
                  source: event.source || 'system',
                  payload: event,
                });
              }
            })();
          } catch (error) {
            console.error('Ошибка подписки на события OpenCode:', error);
          }
        },
      }),
      {
        name: 'ai-panel-store',
        partialize: (state) => ({
          selectedAgentId: state.selectedAgentId,
          activeSessionId: state.activeSessionId,
        }),
      }
    )
  )
);
