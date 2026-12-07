import { FIREBASE_PROJECT_ID, getWorkspaceAccessToken } from './firebase';

export const CHAT_APP_CONSOLE_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${FIREBASE_PROJECT_ID}`;

export class WorkspaceApiError extends Error {
  status: number;
  code?: string;
  isChatAppMissing?: boolean;
  isEnterpriseRequired?: boolean;

  constructor(
    message: string,
    status: number,
    opts?: { code?: string; isChatAppMissing?: boolean; isEnterpriseRequired?: boolean }
  ) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.code = opts?.code;
    this.isChatAppMissing = opts?.isChatAppMissing;
    this.isEnterpriseRequired = opts?.isEnterpriseRequired;
  }
}

async function workspaceFetch<T>(
  url: string,
  options: RequestInit = {},
  serviceLabel = 'Google Workspace'
): Promise<T> {
  const token = getWorkspaceAccessToken();
  if (!token) {
    throw new WorkspaceApiError(
      'Please connect your Google Workspace account first.',
      401
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return {} as T;
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; status?: string; code?: number };
  };

  if (!res.ok) {
    const rawMessage = data?.error?.message || `${serviceLabel} request failed (${res.status}).`;
    const lower = rawMessage.toLowerCase();
    const isChatAppMissing =
      serviceLabel === 'Google Chat' &&
      (res.status === 404 || lower.includes('chat app not found'));
    const isEnterpriseRequired =
      serviceLabel === 'Google Chat' &&
      (res.status === 403 ||
        lower.includes('workspace') ||
        lower.includes('consumer') ||
        lower.includes('permission'));

    if (res.status === 401) {
      throw new WorkspaceApiError(
        'Your Google Workspace session expired. Please reconnect your Google account.',
        401
      );
    }

    throw new WorkspaceApiError(rawMessage, res.status, {
      code: data?.error?.status,
      isChatAppMissing,
      isEnterpriseRequired,
    });
  }

  return data as T;
}

// ============================================================================
// 1. Google Calendar API v3
// ============================================================================
export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export async function listCalendarEvents(maxResults = 15): Promise<CalendarEventItem[]> {
  const nowIso = encodeURIComponent(new Date().toISOString());
  const data = await workspaceFetch<{ items?: CalendarEventItem[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${nowIso}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`,
    { method: 'GET' },
    'Google Calendar'
  );
  return data.items || [];
}

export async function createCalendarEvent(input: {
  summary: string;
  description?: string;
  startIso: string;
  endIso: string;
}): Promise<CalendarEventItem> {
  return workspaceFetch<CalendarEventItem>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary,
        description: input.description || 'Scheduled via ScoreVault Study Hub',
        start: { dateTime: input.startIso },
        end: { dateTime: input.endIso },
      }),
    },
    'Google Calendar'
  );
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
    'Google Calendar'
  );
}

// ============================================================================
// 2. Google Tasks API v1
// ============================================================================
export interface GoogleTaskList {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

export async function listTaskLists(): Promise<GoogleTaskList[]> {
  const data = await workspaceFetch<{ items?: GoogleTaskList[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists',
    { method: 'GET' },
    'Google Tasks'
  );
  return data.items || [];
}

export async function listTasks(taskListId = '@default'): Promise<GoogleTaskItem[]> {
  const data = await workspaceFetch<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&maxResults=30`,
    { method: 'GET' },
    'Google Tasks'
  );
  return data.items || [];
}

export async function createTask(
  input: { title: string; notes?: string; dueIso?: string },
  taskListId = '@default'
): Promise<GoogleTaskItem> {
  return workspaceFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title,
        notes: input.notes || '',
        ...(input.dueIso ? { due: input.dueIso } : {}),
      }),
    },
    'Google Tasks'
  );
}

export async function toggleTaskCompleted(
  task: GoogleTaskItem,
  taskListId = '@default'
): Promise<GoogleTaskItem> {
  const nextStatus = task.status === 'completed' ? 'needsAction' : 'completed';
  return workspaceFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(task.id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: nextStatus,
      }),
    },
    'Google Tasks'
  );
}

export async function deleteTask(taskId: string, taskListId = '@default'): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    { method: 'DELETE' },
    'Google Tasks'
  );
}

// ============================================================================
// 3. Google Forms API v1 + Drive API v3 (List Forms)
// ============================================================================
export interface GoogleFormSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface CreatedGoogleForm {
  formId: string;
  responderUri: string;
  info?: { title?: string };
}

export async function listUserForms(pageSize = 15): Promise<GoogleFormSummary[]> {
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.form' and trashed=false");
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const data = await workspaceFetch<{ files?: GoogleFormSummary[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=${pageSize}&orderBy=modifiedTime desc`,
    { method: 'GET' },
    'Google Forms'
  );
  return data.files || [];
}

export async function createStudyQuizForm(input: {
  title: string;
  sampleQuestion: string;
}): Promise<CreatedGoogleForm> {
  const created = await workspaceFetch<CreatedGoogleForm>(
    'https://forms.googleapis.com/v1/forms',
    {
      method: 'POST',
      body: JSON.stringify({
        info: {
          title: input.title,
          documentTitle: input.title,
        },
      }),
    },
    'Google Forms'
  );

  if (created.formId && input.sampleQuestion.trim()) {
    await workspaceFetch(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              createItem: {
                item: {
                  title: input.sampleQuestion.trim(),
                  questionItem: {
                    question: {
                      required: true,
                      textQuestion: { paragraph: true },
                    },
                  },
                },
                location: { index: 0 },
              },
            },
          ],
        }),
      },
      'Google Forms'
    );
  }

  return created;
}

export async function getFormResponseCount(formId: string): Promise<number> {
  const data = await workspaceFetch<{ responses?: unknown[] }>(
    `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}/responses`,
    { method: 'GET' },
    'Google Forms'
  );
  return data.responses?.length ?? 0;
}

// ============================================================================
// 4. Google Chat API v1 (Requires Business/Enterprise + Chat App Config)
// ============================================================================
export interface GoogleChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
}

export interface GoogleChatMessage {
  name: string;
  text?: string;
  createTime?: string;
  sender?: { displayName?: string; name?: string };
}

export async function listChatSpaces(): Promise<GoogleChatSpace[]> {
  const data = await workspaceFetch<{ spaces?: GoogleChatSpace[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=20',
    { method: 'GET' },
    'Google Chat'
  );
  return data.spaces || [];
}

export async function listSpaceMessages(spaceName: string): Promise<GoogleChatMessage[]> {
  const data = await workspaceFetch<{ messages?: GoogleChatMessage[] }>(
    `https://chat.googleapis.com/v1/${spaceName}/messages?pageSize=15`,
    { method: 'GET' },
    'Google Chat'
  );
  return data.messages || [];
}

export async function sendChatMessage(
  spaceName: string,
  text: string
): Promise<GoogleChatMessage> {
  return workspaceFetch<GoogleChatMessage>(
    `https://chat.googleapis.com/v1/${spaceName}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
    'Google Chat'
  );
}

// ============================================================================
// 5. Google Contacts (People API v1)
// ============================================================================
export interface GoogleContactItem {
  resourceName: string;
  etag?: string;
  names?: { displayName?: string; givenName?: string; familyName?: string }[];
  emailAddresses?: { value?: string }[];
  phoneNumbers?: { value?: string }[];
}

export async function listContacts(pageSize = 25): Promise<GoogleContactItem[]> {
  const data = await workspaceFetch<{ connections?: GoogleContactItem[] }>(
    `https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=${pageSize}&sortOrder=FIRST_NAME_ASCENDING`,
    { method: 'GET' },
    'Google Contacts'
  );
  return data.connections || [];
}

export async function createContact(input: {
  givenName: string;
  familyName?: string;
  email?: string;
  phone?: string;
}): Promise<GoogleContactItem> {
  return workspaceFetch<GoogleContactItem>(
    'https://people.googleapis.com/v1/people:createContact',
    {
      method: 'POST',
      body: JSON.stringify({
        names: [{ givenName: input.givenName, familyName: input.familyName || '' }],
        ...(input.email ? { emailAddresses: [{ value: input.email }] } : {}),
        ...(input.phone ? { phoneNumbers: [{ value: input.phone }] } : {}),
      }),
    },
    'Google Contacts'
  );
}

export async function deleteContact(resourceName: string): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://people.googleapis.com/v1/${resourceName}:deleteContact`,
    { method: 'DELETE' },
    'Google Contacts'
  );
}
