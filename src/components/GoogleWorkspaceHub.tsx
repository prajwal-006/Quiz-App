import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  Info,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Square,
  StickyNote,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  getWorkspaceConnectedEmail,
} from '../lib/firebase';
import {
  blockDigitsKeyDown,
  blockLettersKeyDown,
  NAME_RULE_HINT,
  sanitizeNameInput,
  sanitizeSupportPhoneInput,
  SUPPORT_PHONE_RULE_HINT,
} from '../lib/inputValidation';
import {
  CHAT_APP_CONSOLE_URL,
  createCalendarEvent,
  createContact,
  createStudyQuizForm,
  createTask,
  deleteCalendarEvent,
  deleteContact,
  deleteTask,
  getFormResponseCount,
  listCalendarEvents,
  listChatSpaces,
  listContacts,
  listSpaceMessages,
  listTasks,
  listUserForms,
  sendChatMessage,
  toggleTaskCompleted,
  WorkspaceApiError,
  type CalendarEventItem,
  type GoogleChatMessage,
  type GoogleChatSpace,
  type GoogleContactItem,
  type GoogleFormSummary,
  type GoogleTaskItem,
} from '../lib/workspaceService';

interface GoogleWorkspaceHubProps {
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  onOpenRevision?: () => void;
}

type WorkspaceTab = 'calendar' | 'tasks' | 'forms' | 'keep' | 'chat' | 'contacts';

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  execute: () => Promise<void>;
}

const WORKSPACE_TABS: { id: WorkspaceTab; label: string; icon: typeof Calendar }[] = [
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'forms', label: 'Forms', icon: FileSpreadsheet },
  { id: 'keep', label: 'Keep Notes', icon: StickyNote },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'contacts', label: 'Contacts', icon: Users },
];

function formatDateTimeShort(iso?: string): string {
  if (!iso) return 'All day';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function GoogleWorkspaceHub({ onNotify, onOpenRevision }: GoogleWorkspaceHubProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('calendar');
  const [connectedEmail, setConnectedEmail] = useState<string | null>(() =>
    getWorkspaceAccessToken() ? getWorkspaceConnectedEmail() || 'Connected' : null
  );
  const [connecting, setConnecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [chatSetupNotice, setChatSetupNotice] = useState<string | null>(null);

  // Confirmation modal before ANY mutating/destructive Google Workspace API action
  const [pendingAction, setPendingAction] = useState<PendingConfirmAction | null>(null);
  const [executingConfirm, setExecutingConfirm] = useState(false);

  // Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [calSummary, setCalSummary] = useState('');
  const [calDate, setCalDate] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    return d.toISOString().slice(0, 16);
  });
  const [calDurationMin, setCalDurationMin] = useState(60);

  // Tasks state
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // Forms state
  const [forms, setForms] = useState<GoogleFormSummary[]>([]);
  const [formResponsesMap, setFormResponsesMap] = useState<Record<string, number>>({});
  const [newFormTitle, setNewFormTitle] = useState('');
  const [newFormQuestion, setNewFormQuestion] = useState(
    'Which section felt toughest in today’s mock test and why?'
  );

  // Keep alternative quick-note form (saves to Google Tasks for consumer Gmail accounts)
  const [keepNoteTitle, setKeepNoteTitle] = useState('');
  const [keepNoteBody, setKeepNoteBody] = useState('');

  // Chat state
  const [chatSpaces, setChatSpaces] = useState<GoogleChatSpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<GoogleChatMessage[]>([]);
  const [newChatText, setNewChatText] = useState('');

  // Contacts state
  const [contacts, setContacts] = useState<GoogleContactItem[]>([]);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  const isConnected = Boolean(connectedEmail && getWorkspaceAccessToken());

  const handleConnect = async () => {
    setConnecting(true);
    setErrorText(null);
    try {
      const res = await connectGoogleWorkspace();
      setConnectedEmail(res.email || 'Google Account');
      onNotify(`Connected Google Workspace (${res.email || 'Authorized'}).`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Workspace sign-in was cancelled or blocked.';
      setErrorText(msg);
      onNotify(msg, 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceAccessToken();
    setConnectedEmail(null);
    setEvents([]);
    setTasks([]);
    setForms([]);
    setChatSpaces([]);
    setChatMessages([]);
    setContacts([]);
    setErrorText(null);
    setChatSetupNotice(null);
    onNotify('Disconnected Google Workspace session.');
  };

  const loadActiveTabData = useCallback(async () => {
    if (!getWorkspaceAccessToken()) return;
    if (activeTab === 'keep') {
      setErrorText(null);
      return;
    }

    setLoading(true);
    setErrorText(null);
    setChatSetupNotice(null);

    try {
      if (activeTab === 'calendar') {
        const list = await listCalendarEvents(15);
        setEvents(list);
      } else if (activeTab === 'tasks') {
        const list = await listTasks();
        setTasks(list);
      } else if (activeTab === 'forms') {
        const list = await listUserForms(15);
        setForms(list);
      } else if (activeTab === 'chat') {
        const spaces = await listChatSpaces();
        setChatSpaces(spaces);
        const target = selectedSpace || spaces[0]?.name || '';
        setSelectedSpace(target);
        if (target) {
          const msgs = await listSpaceMessages(target);
          setChatMessages(msgs);
        } else {
          setChatMessages([]);
        }
      } else if (activeTab === 'contacts') {
        const list = await listContacts(25);
        setContacts(list);
      }
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        clearWorkspaceAccessToken();
        setConnectedEmail(null);
      }
      if (
        err instanceof WorkspaceApiError &&
        activeTab === 'chat' &&
        (err.isChatAppMissing || err.isEnterpriseRequired)
      ) {
        setChatSetupNotice(err.message);
      } else {
        setErrorText(err instanceof Error ? err.message : 'Could not load Google Workspace data.');
      }
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedSpace]);

  useEffect(() => {
    if (isConnected) {
      void loadActiveTabData();
    }
  }, [isConnected, activeTab, loadActiveTabData]);

  const runConfirmedAction = async () => {
    if (!pendingAction) return;
    setExecutingConfirm(true);
    try {
      await pendingAction.execute();
      setPendingAction(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      onNotify(msg, 'error');
      setErrorText(msg);
      setPendingAction(null);
    } finally {
      setExecutingConfirm(false);
    }
  };

  // --- Mutating Action Triggers (Every single one opens the confirmation modal) ---
  const promptCreateCalendarEvent = () => {
    const title = calSummary.trim();
    if (!title) {
      onNotify('Enter a study session title first.', 'error');
      return;
    }
    const start = new Date(calDate);
    if (Number.isNaN(start.getTime())) {
      onNotify('Please pick a valid start date and time.', 'error');
      return;
    }
    const end = new Date(start.getTime() + Math.max(15, calDurationMin) * 60_000);

    setPendingAction({
      title: 'Add Study Event to Google Calendar?',
      description: `Create "${title}" on your primary Google Calendar starting ${formatDateTimeShort(
        start.toISOString()
      )} (${calDurationMin} min).`,
      confirmLabel: 'Create Event',
      execute: async () => {
        await createCalendarEvent({
          summary: title,
          startIso: start.toISOString(),
          endIso: end.toISOString(),
        });
        setCalSummary('');
        onNotify('Event added to Google Calendar.');
        await loadActiveTabData();
      },
    });
  };

  const promptDeleteCalendarEvent = (ev: CalendarEventItem) => {
    setPendingAction({
      title: 'Delete Google Calendar Event?',
      description: `Permanently remove "${ev.summary || 'Untitled event'}" from your Google Calendar?`,
      confirmLabel: 'Delete Event',
      destructive: true,
      execute: async () => {
        await deleteCalendarEvent(ev.id);
        onNotify('Calendar event deleted.');
        await loadActiveTabData();
      },
    });
  };

  const promptCreateTask = () => {
    const title = taskTitle.trim();
    if (!title) {
      onNotify('Enter a task title first.', 'error');
      return;
    }
    setPendingAction({
      title: 'Add Task to Google Tasks?',
      description: `Add "${title}" to your default Google Tasks list.`,
      confirmLabel: 'Create Task',
      execute: async () => {
        await createTask({ title, notes: taskNotes.trim() });
        setTaskTitle('');
        setTaskNotes('');
        onNotify('Task added to Google Tasks.');
        await loadActiveTabData();
      },
    });
  };

  const promptToggleTask = (task: GoogleTaskItem) => {
    const markingDone = task.status !== 'completed';
    setPendingAction({
      title: markingDone ? 'Mark Task as Completed?' : 'Reopen Google Task?',
      description: `Update "${task.title}" in Google Tasks to ${
        markingDone ? 'completed' : 'needs action'
      }.`,
      confirmLabel: markingDone ? 'Mark Completed' : 'Reopen Task',
      execute: async () => {
        await toggleTaskCompleted(task);
        onNotify(markingDone ? 'Task marked complete.' : 'Task reopened.');
        await loadActiveTabData();
      },
    });
  };

  const promptDeleteTask = (task: GoogleTaskItem) => {
    setPendingAction({
      title: 'Delete Google Task?',
      description: `Permanently delete "${task.title}" from Google Tasks?`,
      confirmLabel: 'Delete Task',
      destructive: true,
      execute: async () => {
        await deleteTask(task.id);
        onNotify('Task deleted.');
        await loadActiveTabData();
      },
    });
  };

  const promptCreateForm = () => {
    const title = newFormTitle.trim();
    if (!title) {
      onNotify('Enter a form title first.', 'error');
      return;
    }
    setPendingAction({
      title: 'Create New Google Form?',
      description: `Create a new Google Form titled "${title}" in your Google Drive.`,
      confirmLabel: 'Create Form',
      execute: async () => {
        const created = await createStudyQuizForm({
          title,
          sampleQuestion: newFormQuestion,
        });
        setNewFormTitle('');
        onNotify(`Google Form created (${created.formId}).`);
        await loadActiveTabData();
      },
    });
  };

  const promptSaveKeepNoteToTasks = () => {
    const title = keepNoteTitle.trim();
    if (!title) {
      onNotify('Enter a note title first.', 'error');
      return;
    }
    setPendingAction({
      title: 'Save Revision Note to Google Tasks?',
      description: `Save "${title}" as a revision note item inside your Google Tasks list.`,
      confirmLabel: 'Save to Google Tasks',
      execute: async () => {
        await createTask({
          title: `[Note] ${title}`,
          notes: keepNoteBody.trim(),
        });
        setKeepNoteTitle('');
        setKeepNoteBody('');
        onNotify('Revision note saved to Google Tasks.');
      },
    });
  };

  const promptSendChatMessage = () => {
    const text = newChatText.trim();
    if (!selectedSpace || !text) {
      onNotify('Select a Chat space and enter a message first.', 'error');
      return;
    }
    setPendingAction({
      title: 'Send Message in Google Chat?',
      description: `Post "${text.slice(0, 120)}" to the selected Google Chat space.`,
      confirmLabel: 'Send Message',
      execute: async () => {
        await sendChatMessage(selectedSpace, text);
        setNewChatText('');
        onNotify('Message sent to Google Chat.');
        const msgs = await listSpaceMessages(selectedSpace);
        setChatMessages(msgs);
      },
    });
  };

  const promptCreateContact = () => {
    const name = contactName.trim();
    if (!name) {
      onNotify('Enter a mentor or study partner name first.', 'error');
      return;
    }
    const [givenName, ...rest] = name.split(' ');
    const familyName = rest.join(' ');
    setPendingAction({
      title: 'Add Contact to Google Contacts?',
      description: `Create a Google Contact for "${name}"${contactEmail ? ` (${contactEmail})` : ''}.`,
      confirmLabel: 'Save Contact',
      execute: async () => {
        await createContact({
          givenName,
          familyName,
          email: contactEmail.trim() || undefined,
          phone: contactPhone.trim() || undefined,
        });
        setContactName('');
        setContactEmail('');
        setContactPhone('');
        onNotify('Contact added to Google Contacts.');
        await loadActiveTabData();
      },
    });
  };

  const promptDeleteContact = (contact: GoogleContactItem) => {
    const label = contact.names?.[0]?.displayName || contact.emailAddresses?.[0]?.value || 'Contact';
    setPendingAction({
      title: 'Delete Google Contact?',
      description: `Permanently delete "${label}" from your Google Contacts?`,
      confirmLabel: 'Delete Contact',
      destructive: true,
      execute: async () => {
        await deleteContact(contact.resourceName);
        onNotify('Contact deleted.');
        await loadActiveTabData();
      },
    });
  };

  const handleLoadFormResponses = async (formId: string) => {
    try {
      const count = await getFormResponseCount(formId);
      setFormResponsesMap((prev) => ({ ...prev, [formId]: count }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not fetch response count.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <header className="bg-white border border-amber-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-mono font-bold text-[#CA8A04]">GOOGLE WORKSPACE STUDY HUB</p>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">
            Calendar, Tasks, Forms, Keep, Chat &amp; Contacts
          </h1>
          <p className="text-sm text-slate-600">
            Sync mock test schedules, daily study checklists, quiz forms, study groups, and mentor
            contacts directly with your Google account.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isConnected ? (
            <>
              <div className="text-right hidden sm:block">
                <p className="text-[11px] font-bold text-emerald-700">Connected (In-Memory)</p>
                <p className="text-xs text-slate-600 font-mono">{connectedEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => void loadActiveTabData()}
                disabled={loading}
                className="p-2.5 text-slate-700 bg-[#FFFBEB] hover:bg-[#FEF9C3] border border-amber-200 rounded-xl cursor-pointer"
                title="Refresh Workspace data"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={connecting}
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#1F1F1F] bg-white hover:bg-slate-50 border border-[#747775] rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>{connecting ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </header>

      {/* 6-Tab Workspace Navigation */}
      <div
        role="tablist"
        aria-label="Google Workspace apps"
        className="flex items-center gap-1.5 p-1.5 bg-[#FEF9C3]/70 border border-[#FDE68A] rounded-xl overflow-x-auto"
      >
        {WORKSPACE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'bg-[#0F172A] text-[#FACC15]' : 'text-slate-700 hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Not Connected Gate */}
      {!isConnected && activeTab !== 'keep' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <p className="text-base font-bold text-[#0F172A]">
            Connect Google Workspace to use {WORKSPACE_TABS.find((t) => t.id === activeTab)?.label}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your Google OAuth access token is kept strictly in browser memory for this session and
            cleared automatically on sign-out. Every change asks for your explicit confirmation.
          </p>
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-2.5 px-5 py-2.5 text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
          >
            {connecting ? 'Connecting...' : 'Sign in with Google'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {errorText && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-3 rounded-xl flex items-center justify-between gap-3">
              <span>{errorText}</span>
              <button
                type="button"
                onClick={() => setErrorText(null)}
                className="text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: GOOGLE CALENDAR */}
          {activeTab === 'calendar' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit">
                <h2 className="text-sm font-bold text-[#0F172A]">Schedule Mock Test / Study Block</h2>
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={calSummary}
                    onChange={(e) => setCalSummary(e.target.value)}
                    placeholder="e.g., SBI Clerk Full-Length Mock #3"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="datetime-local"
                      value={calDate}
                      onChange={(e) => setCalDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                    />
                    <select
                      value={calDurationMin}
                      onChange={(e) => setCalDurationMin(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    >
                      <option value={30}>30 minutes</option>
                      <option value={60}>60 minutes</option>
                      <option value={90}>90 minutes</option>
                      <option value={120}>120 minutes</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={promptCreateCalendarEvent}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add to Google Calendar
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Upcoming Calendar Events</h2>
                  <span className="text-xs font-mono text-slate-500">{events.length}</span>
                </div>
                {loading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading events...</div>
                ) : events.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No upcoming events found on your primary Google Calendar.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {events.map((ev) => (
                      <div key={ev.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">
                            {ev.summary || 'Untitled Event'}
                          </p>
                          <p className="text-xs font-mono text-slate-500 mt-0.5">
                            {formatDateTimeShort(ev.start?.dateTime || ev.start?.date)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {ev.htmlLink && (
                            <a
                              href={ev.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 text-slate-500 hover:text-[#0F172A] rounded-lg"
                              title="Open in Google Calendar"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => promptDeleteCalendarEvent(ev)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Delete event"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: GOOGLE TASKS */}
          {activeTab === 'tasks' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit">
                <h2 className="text-sm font-bold text-[#0F172A]">Add Daily Study Task</h2>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Revise Seating Arrangement shortcuts"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                />
                <textarea
                  rows={2}
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder="Optional study notes or target accuracy..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={promptCreateTask}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Google Task
                </button>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Your Google Tasks</h2>
                  <span className="text-xs font-mono text-slate-500">{tasks.length}</span>
                </div>
                {loading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading tasks...</div>
                ) : tasks.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No tasks found in your default list.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {tasks.map((task) => {
                      const done = task.status === 'completed';
                      return (
                        <div key={task.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => promptToggleTask(task)}
                            className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                          >
                            {done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-semibold ${
                                  done ? 'line-through text-slate-400' : 'text-[#0F172A]'
                                }`}
                              >
                                {task.title}
                              </p>
                              {task.notes && (
                                <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                                  {task.notes}
                                </p>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => promptDeleteTask(task)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Delete task"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: GOOGLE FORMS */}
          {activeTab === 'forms' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit">
                <h2 className="text-sm font-bold text-[#0F172A]">Create Study Quiz / Feedback Form</h2>
                <input
                  type="text"
                  value={newFormTitle}
                  onChange={(e) => setNewFormTitle(e.target.value)}
                  placeholder="e.g., SBI PO Quant Doubt Collection"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                />
                <textarea
                  rows={2}
                  value={newFormQuestion}
                  onChange={(e) => setNewFormQuestion(e.target.value)}
                  placeholder="First question to include in the form..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={promptCreateForm}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Google Form
                </button>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Your Google Forms</h2>
                  <span className="text-xs font-mono text-slate-500">{forms.length}</span>
                </div>
                {loading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading forms...</div>
                ) : forms.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No Google Forms found in Drive yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {forms.map((f) => (
                      <div key={f.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">{f.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Updated {formatDateTimeShort(f.modifiedTime)}
                            {formResponsesMap[f.id] !== undefined
                              ? ` · ${formResponsesMap[f.id]} responses`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleLoadFormResponses(f.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                          >
                            Responses
                          </button>
                          {f.webViewLink && (
                            <a
                              href={f.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 text-slate-500 hover:text-[#0F172A] rounded-lg"
                              title="Open Form"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: GOOGLE KEEP (Enterprise-Only Notice + Instant Consumer Gmail Alternative) */}
          {activeTab === 'keep' && (
            <div className="bg-white border border-amber-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-start gap-3 bg-[#FFFBEB] border border-amber-200 rounded-xl p-4">
                <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-slate-700 leading-relaxed">
                  <p className="font-bold text-[#0F172A]">
                    Google Keep API requires Google Workspace Enterprise Domain-Wide Delegation
                  </p>
                  <p>
                    Google restricts direct Keep API scopes to Enterprise Workspace service accounts
                    and does not allow consumer Gmail OAuth apps to read or edit Keep notes directly.
                    Below, you can save revision notes straight to your connected{' '}
                    <strong>Google Tasks</strong> list or open ScoreVault’s built-in{' '}
                    <strong>Revision Notebook</strong>.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2.5 border border-slate-200 rounded-xl p-4">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Save Quick Study Note to Google Tasks
                  </h3>
                  <input
                    type="text"
                    value={keepNoteTitle}
                    onChange={(e) => setKeepNoteTitle(e.target.value)}
                    placeholder="Formula or concept title..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                  <textarea
                    rows={3}
                    value={keepNoteBody}
                    onChange={(e) => setKeepNoteBody(e.target.value)}
                    placeholder="Key shortcut, exception, or revision reminder..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                  <button
                    type="button"
                    disabled={!isConnected}
                    onClick={promptSaveKeepNoteToTasks}
                    className="w-full px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    {isConnected ? 'Save Note to Google Tasks' : 'Connect Google Account First'}
                  </button>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      ScoreVault Revision Notebook
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Every bookmarked mock question, personal formula note, and mistake review card
                      is automatically synced inside ScoreVault’s Revision Vault for offline-ready
                      revision.
                    </p>
                  </div>
                  {onOpenRevision && (
                    <button
                      type="button"
                      onClick={onOpenRevision}
                      className="w-full px-4 py-2 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl cursor-pointer"
                    >
                      Open Revision Notebook
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: GOOGLE CHAT */}
          {activeTab === 'chat' && (
            <div className="space-y-4">
              {chatSetupNotice ? (
                <div className="bg-[#FFFBEB] border border-amber-300 rounded-2xl p-6 space-y-3">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Google Chat App Setup / Workspace Account Required
                  </h2>
                  <p className="text-xs text-slate-700 leading-relaxed">{chatSetupNotice}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Google Chat API requires a Google Workspace Business/Enterprise account and a
                    one-time Chat App configuration in Google Cloud Console (set an App name, Avatar
                    URL, and Description).
                  </p>
                  <a
                    href={CHAT_APP_CONSOLE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl"
                  >
                    Configure Google Chat App in Cloud Console
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-[#0F172A]">
                      Study Spaces ({chatSpaces.length})
                    </div>
                    {chatSpaces.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No Google Chat spaces found.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {chatSpaces.map((sp) => (
                          <button
                            key={sp.name}
                            type="button"
                            onClick={() => setSelectedSpace(sp.name)}
                            className={`w-full text-left px-4 py-3 text-xs font-semibold cursor-pointer ${
                              selectedSpace === sp.name
                                ? 'bg-[#FEF9C3] text-[#0F172A] font-bold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {sp.displayName || sp.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-4 min-h-[260px]">
                    <div className="space-y-2.5 max-h-72 overflow-y-auto">
                      {chatMessages.length === 0 ? (
                        <p className="text-xs text-slate-500 py-8 text-center">
                          Select a space to view recent messages.
                        </p>
                      ) : (
                        chatMessages.map((msg) => (
                          <div
                            key={msg.name}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span className="font-bold text-[#0F172A]">
                                {msg.sender?.displayName || 'Member'}
                              </span>
                              <span>{formatDateTimeShort(msg.createTime)}</span>
                            </div>
                            <p className="text-xs text-slate-700">{msg.text}</p>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <input
                        type="text"
                        value={newChatText}
                        onChange={(e) => setNewChatText(e.target.value)}
                        placeholder="Write a message to your study space..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={promptSendChatMessage}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Send
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: GOOGLE CONTACTS (PEOPLE API) */}
          {activeTab === 'contacts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit">
                <h2 className="text-sm font-bold text-[#0F172A]">Add Mentor / Study Partner</h2>
                <div>
                  <input
                    type="text"
                    pattern="[^\d]{2,80}"
                    title={NAME_RULE_HINT}
                    value={contactName}
                    onKeyDown={blockDigitsKeyDown}
                    onChange={(e) => setContactName(sanitizeNameInput(e.target.value))}
                    placeholder="Full Name (letters only, no numbers)"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">{NAME_RULE_HINT}</p>
                </div>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email address (optional)"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
                <div>
                  <input
                    type="tel"
                    inputMode="tel"
                    pattern="[0-9+\-\s()]{7,18}"
                    title={SUPPORT_PHONE_RULE_HINT}
                    value={contactPhone}
                    onKeyDown={(e) => blockLettersKeyDown(e, true)}
                    onChange={(e) => setContactPhone(sanitizeSupportPhoneInput(e.target.value))}
                    placeholder="Phone number (digits only, no letters)"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">{SUPPORT_PHONE_RULE_HINT}</p>
                </div>
                <button
                  type="button"
                  onClick={promptCreateContact}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Save to Google Contacts
                </button>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Google Contacts</h2>
                  <span className="text-xs font-mono text-slate-500">{contacts.length}</span>
                </div>
                {loading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading contacts...</div>
                ) : contacts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No contacts found yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {contacts.map((c) => {
                      const name = c.names?.[0]?.displayName || 'Unnamed Contact';
                      const email = c.emailAddresses?.[0]?.value;
                      const phone = c.phoneNumbers?.[0]?.value;
                      return (
                        <div
                          key={c.resourceName}
                          className="px-5 py-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0F172A] truncate">{name}</p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {[email, phone].filter(Boolean).join(' · ') || 'No email/phone'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => promptDeleteContact(c)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Delete contact"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mandatory Confirmation Modal before EVERY mutating/destructive Google Workspace call */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    pendingAction.destructive
                      ? 'bg-red-50 border-red-200 text-red-600'
                      : 'bg-[#FEF9C3] border-amber-300 text-[#0F172A]'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <h3 id="workspace-confirm-title" className="text-base font-bold text-[#0F172A]">
                    {pendingAction.title}
                  </h3>
                  <p className="text-xs text-slate-500">Confirm Google Workspace change</p>
                </div>
              </div>
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => setPendingAction(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{pendingAction.description}</p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => void runConfirmedAction()}
                className={`px-4 py-2 text-xs font-bold rounded-lg disabled:opacity-60 cursor-pointer ${
                  pendingAction.destructive
                    ? 'text-white bg-red-600 hover:bg-red-700'
                    : 'text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308]'
                }`}
              >
                {executingConfirm ? 'Processing...' : pendingAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
