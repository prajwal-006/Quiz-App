import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  connectGoogleCalendar,
  createScheduledTestDoc,
  createTestCalendarEvent,
  deleteScheduledTestDoc,
  deleteTestCalendarEvent,
  disconnectGoogleCalendar,
  formatCalendarDateTime,
  subscribeCalendarAuth,
  subscribeToScheduledTests,
  toggleScheduledTestActive,
  toLocalDateInputValue,
  toLocalTimeInputValue,
  updateScheduledTestDoc,
  updateTestCalendarEvent,
} from '../../lib/googleCalendarService';
import { sendAdminPushNotification } from '../../lib/pushNotificationService';
import {
  ALL_EXAM_CATEGORIES,
  EXAM_CATEGORY_LABELS,
  hasPassAccessForCategory,
  resolveScheduledTestCategory,
  type ExamCategory,
  type ScheduledTestAudience,
  type ScheduledTestEvent,
  type UpscTreeNode,
  type UserProfile,
} from '../../types/platform';
import { GoogleSignInCalendarButton } from '../MarkTestCalendarModal';

interface AdminCalendarScheduleTabProps {
  canEditCalendar: boolean;
  upscNodes: UpscTreeNode[];
  users: UserProfile[];
  onNotify: (msg: string) => void;
}

const REMINDER_OPTIONS = [
  { label: '15 minutes before', value: 15 },
  { label: '30 minutes before', value: 30 },
  { label: '1 hour before', value: 60 },
  { label: '1 day before', value: 1440 },
];

export function AdminCalendarScheduleTab({
  canEditCalendar,
  upscNodes,
  users,
  onNotify,
}: AdminCalendarScheduleTabProps) {
  const [calendarAuth, setCalendarAuth] = useState<{ connected: boolean; email: string | null }>({
    connected: false,
    email: null,
  });
  const [connecting, setConnecting] = useState(false);
  const [scheduledTests, setScheduledTests] = useState<ScheduledTestEvent[]>([]);

  // Form state (supports both Creating and Editing calendar items)
  const publishedTests = useMemo(
    () =>
      upscNodes
        .filter((n) => n.nodeType === 'test' && n.isPublished !== false)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.title.localeCompare(b.title)),
    [upscNodes]
  );

  const defaultTomorrow = useMemo(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setHours(9, 30, 0, 0);
    return d;
  }, []);

  const [editingSchedule, setEditingSchedule] = useState<ScheduledTestEvent | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string>('');
  const [testTitle, setTestTitle] = useState('');
  const [examCategory, setExamCategory] = useState<ExamCategory>('upsc_psc');
  const [examLabel, setExamLabel] = useState('UPSC Prelims');
  const [description, setDescription] = useState('');
  const [dateVal, setDateVal] = useState(() => toLocalDateInputValue(defaultTomorrow));
  const [timeVal, setTimeVal] = useState(() => toLocalTimeInputValue(defaultTomorrow));
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [reminderMinutes, setReminderMinutes] = useState(30);

  // Automatic Push Notification toggle (always ON by default — strictly targets paid holders of examCategory)
  const [sendPushAlert, setSendPushAlert] = useState(true);

  // Optional Google Calendar sync for the root owner
  const [sendCalendarInvite, setSendCalendarInvite] = useState(false);
  const [audience, setAudience] = useState<ScheduledTestAudience>('pass_holders');
  const [customEmailsInput, setCustomEmailsInput] = useState('');

  // Confirmation dialogs
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ScheduledTestEvent | null>(null);
  const [alsoDeleteGoogleEvent, setAlsoDeleteGoogleEvent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => subscribeCalendarAuth(setCalendarAuth), []);
  useEffect(() => subscribeToScheduledTests(canEditCalendar, setScheduledTests), [canEditCalendar]);

  const allStudentEmails = useMemo(
    () =>
      Array.from(
        new Set(
          users
            .map((u) => (u.email || '').trim().toLowerCase())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
        )
      ),
    [users]
  );

  const passHolderEmails = useMemo(
    () =>
      Array.from(
        new Set(
          users
            .filter((u) => hasPassAccessForCategory(u, [], examCategory))
            .map((u) => (u.email || '').trim().toLowerCase())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
        )
      ),
    [users, examCategory]
  );

  const selectedEmails = useMemo(() => {
    if (audience === 'all') return allStudentEmails.slice(0, 100);
    if (audience === 'pass_holders') return passHolderEmails.slice(0, 100);
    return Array.from(
      new Set(
        customEmailsInput
          .split(/[\s,;]+/)
          .map((e) => e.trim().toLowerCase())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      )
    ).slice(0, 100);
  }, [audience, allStudentEmails, passHolderEmails, customEmailsInput]);

  const resetForm = () => {
    setEditingSchedule(null);
    setSelectedTestId('');
    setTestTitle('');
    setExamCategory('upsc_psc');
    setExamLabel('UPSC Prelims');
    setDescription('');
    setDateVal(toLocalDateInputValue(defaultTomorrow));
    setTimeVal(toLocalTimeInputValue(defaultTomorrow));
    setDurationMinutes(120);
    setReminderMinutes(30);
    setSendPushAlert(true);
    setErrorMsg(null);
  };

  const handleStartEdit = (item: ScheduledTestEvent) => {
    setEditingSchedule(item);
    setSelectedTestId(item.testId || '');
    setTestTitle(item.testTitle);
    setExamCategory(resolveScheduledTestCategory(item, upscNodes));
    setExamLabel(item.examLabel || 'UPSC Prelims');
    setDescription(item.description || '');
    const dt = new Date(item.scheduledStartIso);
    if (Number.isFinite(dt.getTime())) {
      setDateVal(toLocalDateInputValue(dt));
      setTimeVal(toLocalTimeInputValue(dt));
    }
    setDurationMinutes(item.durationMinutes || 120);
    setReminderMinutes(item.reminderMinutes || 30);
    setSendPushAlert(true);
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTest = (id: string) => {
    setSelectedTestId(id);
    const found = publishedTests.find((t) => t.id === id);
    if (found) {
      setTestTitle(found.title);
      setDurationMinutes(found.durationMinutes || 120);
      if (found.sectionTag) setExamLabel(found.sectionTag);
      const inferredCategory = resolveScheduledTestCategory(
        {
          testId: found.id,
          examLabel: found.sectionTag || '',
          testTitle: found.title,
        },
        upscNodes
      );
      setExamCategory(inferredCategory);
      if (found.description && !description.trim()) {
        setDescription(found.description.slice(0, 300));
      }
    }
  };

  const computedStartIso = useMemo(() => {
    if (!dateVal || !timeVal) return '';
    const dt = new Date(`${dateVal}T${timeVal}:00`);
    return Number.isFinite(dt.getTime()) ? dt.toISOString() : '';
  }, [dateVal, timeVal]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const res = await connectGoogleCalendar();
      onNotify(`Connected Google Calendar (${res.email}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Google Calendar connection was cancelled.'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!canEditCalendar) {
      setErrorMsg('Only the Owner or admins granted Test Calendar permission can edit dates.');
      return;
    }
    if (!testTitle.trim() || testTitle.trim().length < 2) {
      setErrorMsg('Please enter a test name or calendar announcement.');
      return;
    }
    if (!computedStartIso) {
      setErrorMsg('Please choose a valid date and time.');
      return;
    }
    if (!editingSchedule && sendCalendarInvite && !calendarAuth.connected) {
      setErrorMsg(
        'Connect your Google Calendar first to send calendar invites, or uncheck Google Calendar invite to publish and push-notify directly.'
      );
      return;
    }
    setConfirmSaveOpen(true);
  };

  const buildPushPayload = (isEdit: boolean) => {
    const cleanTitle = testTitle.trim();
    const cleanExam = examLabel.trim() || EXAM_CATEGORY_LABELS[examCategory];
    const whenText = formatCalendarDateTime(computedStartIso);
    const noteSuffix = description.trim() ? ` — ${description.trim()}` : '';
    const title = (
      isEdit ? `Test Date Updated: ${cleanTitle}` : `New Test Date: ${cleanTitle}`
    ).slice(0, 100);
    const body = `${cleanExam} · ${whenText} (${durationMinutes} mins)${noteSuffix}`.slice(0, 320);

    return {
      title,
      body,
      actionUrl: '/planner',
      actionLabel: 'View Calendar',
      examCategory,
      audience: 'signed_in' as const,
      priority: 'urgent' as const,
      ttlSeconds: 86400,
      sendPhonePush: true,
    };
  };

  const handleConfirmSave = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !canEditCalendar) {
      setErrorMsg('Only Owners or admins with Test Calendar permission can modify the calendar.');
      setConfirmSaveOpen(false);
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const isEdit = Boolean(editingSchedule);

      if (editingSchedule) {
        if (editingSchedule.googleCalendarEventId && calendarAuth.connected) {
          await updateTestCalendarEvent(editingSchedule.googleCalendarEventId, {
            title: `${examLabel.trim() || 'UPSC Mock'}: ${testTitle.trim()}`,
            startIso: computedStartIso,
            durationMinutes,
            reminderMinutes,
          }).catch(() => undefined);
        }

        await updateScheduledTestDoc(editingSchedule.id, {
          testId: selectedTestId,
          testTitle: testTitle.trim(),
          examLabel: examLabel.trim() || EXAM_CATEGORY_LABELS[examCategory],
          examCategory,
          description: description.trim(),
          scheduledStartIso: computedStartIso,
          durationMinutes,
          reminderMinutes,
        });
      } else {
        const scheduleId = `sched_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        let googleEventId = '';
        let googleLink = '';
        let invitedCount = 0;

        if (sendCalendarInvite && calendarAuth.connected) {
          const created = await createTestCalendarEvent({
            title: `${examLabel.trim() || EXAM_CATEGORY_LABELS[examCategory]}: ${testTitle.trim()}`,
            description:
              description.trim() ||
              `Official test date scheduled on the calendar (${testTitle.trim()}).`,
            startIso: computedStartIso,
            durationMinutes,
            reminderMinutes,
            testId: selectedTestId || undefined,
            scheduleId,
            attendeeEmails: selectedEmails,
            sendUpdates: selectedEmails.length > 0 ? 'all' : 'none',
          });
          googleEventId = created.id || '';
          googleLink = created.htmlLink || '';
          invitedCount = selectedEmails.length;
        }

        await createScheduledTestDoc({
          id: scheduleId,
          testId: selectedTestId,
          testTitle: testTitle.trim(),
          examLabel: examLabel.trim() || EXAM_CATEGORY_LABELS[examCategory],
          examCategory,
          description: description.trim(),
          scheduledStartIso: computedStartIso,
          durationMinutes,
          reminderMinutes,
          audience,
          invitedCount,
          googleCalendarEventId: googleEventId,
          googleCalendarLink: googleLink,
          createdByUid: currentUser.uid,
          createdByEmail: currentUser.email || 'prajwal.gkvk@gmail.com',
        });
      }

      let pushStatusNote = '';
      if (sendPushAlert) {
        try {
          const pushResult = await sendAdminPushNotification(buildPushPayload(isEdit));
          pushStatusNote =
            pushResult.deliveredCount > 0
              ? ` Push alert sent to ${pushResult.deliveredCount} device${
                  pushResult.deliveredCount === 1 ? '' : 's'
                } & website bell.`
              : ' Published to website notification bell & push queue.';
        } catch (pushErr) {
          pushStatusNote = ` (Calendar saved, but push failed: ${
            pushErr instanceof Error ? pushErr.message : 'unknown error'
          })`;
        }
      }

      setConfirmSaveOpen(false);
      resetForm();
      onNotify(
        `${isEdit ? 'Calendar entry updated!' : 'Calendar entry published!'}${pushStatusNote}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save calendar entry.');
      setConfirmSaveOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canEditCalendar) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (alsoDeleteGoogleEvent && deleteTarget.googleCalendarEventId && calendarAuth.connected) {
        await deleteTestCalendarEvent(
          deleteTarget.googleCalendarEventId,
          deleteTarget.invitedCount > 0 ? 'all' : 'none'
        ).catch(() => undefined);
      }
      await deleteScheduledTestDoc(deleteTarget.id);
      if (editingSchedule?.id === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
      onNotify('Calendar entry removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove scheduled test.');
    } finally {
      setBusy(false);
    }
  };

  // Hard guard if rendered without Owner or delegated Test Calendar permission
  if (!canEditCalendar) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="text-base font-bold text-slate-900">Calendar Editing Restricted</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          Only Owners or admins explicitly granted the &ldquo;Test Calendar &amp; Push Alerts&rdquo;
          permission in the Admin Team Tree can edit official calendar dates.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Optional Google Calendar Connection */}
      <div className="rounded-2xl bg-[#0F172A] text-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-[#FACC15] inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Owner &amp; Permitted Admins Calendar
          </p>
          <h3 className="text-base sm:text-lg font-bold">
            Post or update official test dates &amp; notify paid exam holders
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Editable only by Owners and admins permitted in Admin Team Tree. Test dates and push
            notifications are visible strictly to learners who hold an active paid pass for the
            selected exam category.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {calendarAuth.connected ? (
            <>
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-semibold text-emerald-300">
                Google Calendar: {calendarAuth.email}
              </span>
              <button
                type="button"
                onClick={() => {
                  disconnectGoogleCalendar();
                  onNotify('Disconnected Google Calendar session.');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          ) : (
            <GoogleSignInCalendarButton
              loading={connecting}
              label="Optional: Link Google Calendar"
              onClick={() => void handleConnect()}
            />
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {errorMsg}
        </div>
      )}

      {/* Create / Edit Calendar Entry Form */}
      <form
        onSubmit={handleReviewSubmit}
        className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-slate-900">
              {editingSchedule
                ? `Editing: ${editingSchedule.testTitle}`
                : '1. Mention Test Date, Time or Calendar Note'}
            </h4>
            <p className="text-xs text-slate-500">
              Pick an existing mock test to link it directly, or type any upcoming test date or
              schedule notice.
            </p>
          </div>
          {editingSchedule && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Link Existing Mock Test (optional)
            </label>
            <select
              value={selectedTestId}
              onChange={(e) => handleSelectTest(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            >
              <option value="">— Custom test date or calendar note —</option>
              {publishedTests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.durationMinutes || 60} mins)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Test Name or Announcement *
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              placeholder="e.g. Sunday All-India UPSC Prelims GS Mock #4"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Paid Exam Category *
            </label>
            <select
              value={examCategory}
              onChange={(e) => {
                const nextCat = e.target.value as ExamCategory;
                setExamCategory(nextCat);
                if (!examLabel.trim() || Object.values(EXAM_CATEGORY_LABELS).includes(examLabel.trim())) {
                  setExamLabel(EXAM_CATEGORY_LABELS[nextCat]);
                }
              }}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold"
            >
              {ALL_EXAM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EXAM_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Sub-Exam / Label</label>
            <input
              type="text"
              maxLength={80}
              value={examLabel}
              onChange={(e) => setExamLabel(e.target.value)}
              placeholder="e.g. UPSC Prelims"
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Test Date *</label>
            <input
              type="date"
              required
              value={dateVal}
              onChange={(e) => setDateVal(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Start Time *</label>
            <input
              type="time"
              required
              value={timeVal}
              onChange={(e) => setTimeVal(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Duration (mins)</label>
            <input
              type="number"
              min={5}
              max={360}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-700">
              Note / Syllabus / Details (included in push notification)
            </label>
            <input
              type="text"
              maxLength={360}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Covers Polity + Current Affairs Jan–Jun. Join 10 minutes early."
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Reminder Lead Time</label>
            <select
              value={reminderMinutes}
              onChange={(e) => setReminderMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900"
            >
              {REMINDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Automatic Push Notification (Default ON) */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={sendPushAlert}
              onChange={(e) => setSendPushAlert(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#0F172A] rounded"
            />
            <div>
              <span className="text-xs sm:text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-amber-700" />
                Notify paid {EXAM_CATEGORY_LABELS[examCategory]} students via Website &amp; Phone Push
              </span>
              <span className="text-xs text-slate-600 block mt-0.5">
                Strictly notifies ONLY learners who have an active paid pass covering{' '}
                <strong>{EXAM_CATEGORY_LABELS[examCategory]}</strong> (website bell &amp; phone
                push). Unpaid users will not see or receive this alert.
              </span>
            </div>
          </label>

          {/* Optional Google Calendar Invite (Create mode only) */}
          {!editingSchedule && (
            <>
              <label className="flex items-start gap-3 cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={sendCalendarInvite}
                  onChange={(e) => setSendCalendarInvite(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#0F172A] rounded"
                />
                <div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800 block">
                    Optional: Also create event on my Google Calendar &amp; email invites
                  </span>
                  <span className="text-xs text-slate-500 block">
                    Requires connecting your Google Calendar above. Not required for website
                    calendar display or push notifications.
                  </span>
                </div>
              </label>

              {sendCalendarInvite && (
                <div className="pl-7 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAudience('all')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        audience === 'all'
                          ? 'border-[#0F172A] bg-[#FEF9C3]/60 text-[#0F172A]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold">All Registered Students</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {allStudentEmails.length} email{allStudentEmails.length === 1 ? '' : 's'}{' '}
                        ready
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAudience('pass_holders')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        audience === 'pass_holders'
                          ? 'border-[#0F172A] bg-[#FEF9C3]/60 text-[#0F172A]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold">Active Pro Pass Holders</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {passHolderEmails.length} email{passHolderEmails.length === 1 ? '' : 's'}{' '}
                        ready
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAudience('selected')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        audience === 'selected'
                          ? 'border-[#0F172A] bg-[#FEF9C3]/60 text-[#0F172A]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold">Specific Student Emails</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Paste emails manually</p>
                    </button>
                  </div>

                  {audience === 'selected' && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Student Email Addresses (comma or line separated)
                      </label>
                      <textarea
                        rows={2}
                        value={customEmailsInput}
                        onChange={(e) => setCustomEmailsInput(e.target.value)}
                        placeholder="student1@gmail.com, student2@gmail.com"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white text-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          {editingSchedule && (
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            {editingSchedule
              ? sendPushAlert
                ? 'Save Update & Notify Users'
                : 'Save Calendar Update'
              : sendPushAlert
              ? 'Publish Date & Notify Users'
              : 'Publish to Calendar'}
          </button>
        </div>
      </form>

      {/* Scheduled Tests List */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-600" />
              Official Calendar Entries ({scheduledTests.length})
            </h4>
            <p className="text-xs text-slate-500">
              Active dates appear read-only on users&apos; home screen and Test Calendar page.
            </p>
          </div>
        </div>

        {scheduledTests.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No dates added yet. Use the form above to publish a test date and notify all users.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scheduledTests.map((item) => (
              <div
                key={item.id}
                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  editingSchedule?.id === item.id ? 'bg-amber-50/50' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-bold text-amber-800">
                      {EXAM_CATEGORY_LABELS[resolveScheduledTestCategory(item, upscNodes)]}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-semibold text-slate-700">{item.examLabel}</span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`font-semibold ${
                        item.isActive ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {item.isActive ? 'Visible to Paid Pass Holders' : 'Hidden'}
                    </span>
                    {item.invitedCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                          <Users className="w-3 h-3" />
                          {item.invitedCount} email invite{item.invitedCount === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900 truncate">{item.testTitle}</p>
                  <p className="text-xs text-slate-600 font-mono inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {formatCalendarDateTime(item.scheduledStartIso)} · {item.durationMinutes} mins
                  </p>
                  {item.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{item.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {item.googleCalendarLink && (
                    <a
                      href={item.googleCalendarLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      Google Calendar
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-amber-400 hover:bg-amber-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void toggleScheduledTestActive(item.id, !item.isActive).then(() =>
                        onNotify(
                          item.isActive ? 'Hidden from users.' : 'Now visible to users.'
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {item.isActive ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    {item.isActive ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlsoDeleteGoogleEvent(Boolean(item.googleCalendarEventId));
                      setDeleteTarget(item);
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 hover:border-red-300 hover:text-red-600 text-slate-500 cursor-pointer"
                    title="Delete calendar entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Modal: Publish / Update + Push Notification */}
      {confirmSaveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              {editingSchedule ? 'Confirm Calendar Update' : 'Confirm New Test Date'}
            </h3>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 text-xs text-slate-700">
              <p className="font-bold text-slate-900 text-sm">{testTitle}</p>
              <p>
                <strong>When:</strong> {formatCalendarDateTime(computedStartIso)} ({durationMinutes}{' '}
                mins)
              </p>
              {description.trim() && (
                <p>
                  <strong>Note:</strong> {description.trim()}
                </p>
              )}
              <p>
                <strong>Visibility:</strong> Shown strictly to students who paid for{' '}
                <strong>{EXAM_CATEGORY_LABELS[examCategory]}</strong> (or All-Access Pass).
              </p>
              {sendPushAlert && (
                <p className="text-emerald-800 font-semibold">
                  <strong>Push Notification:</strong> Sends immediately ONLY to paid{' '}
                  {EXAM_CATEGORY_LABELS[examCategory]} students&apos; phones &amp; notification
                  bells.
                </p>
              )}
              {!editingSchedule && sendCalendarInvite && calendarAuth.connected && (
                <p>
                  <strong>Google Calendar:</strong> Creates event on{' '}
                  <strong>{calendarAuth.email}</strong>
                  {selectedEmails.length > 0
                    ? ` & emails ${selectedEmails.length} student${
                        selectedEmails.length === 1 ? '' : 's'
                      }.`
                    : '.'}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmSaveOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSave()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CalendarCheck className="w-3.5 h-3.5" />
                    {sendPushAlert ? 'Confirm & Notify Users' : 'Confirm & Save'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Delete Calendar Entry */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Delete Calendar Entry?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Remove <strong>{deleteTarget.testTitle}</strong> (
              {formatCalendarDateTime(deleteTarget.scheduledStartIso)}) from the official schedule?
            </p>
            {deleteTarget.googleCalendarEventId && calendarAuth.connected && (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoDeleteGoogleEvent}
                  onChange={(e) => setAlsoDeleteGoogleEvent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-red-600"
                />
                <span>
                  Also delete this event from Google Calendar
                  {deleteTarget.invitedCount > 0 ? ' and notify invited students' : ''}.
                </span>
              </label>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
