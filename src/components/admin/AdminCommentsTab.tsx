import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageSquare,
  Pin,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { deleteTestComment, replyOrPinCommentAdmin } from '../../lib/platformService';
import { formatDateShort, type CommentCategory, type TestComment } from '../../types/platform';

interface AdminCommentsTabProps {
  comments: TestComment[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const CATEGORY_LABELS: Record<CommentCategory, string> = {
  doubt: 'Doubt',
  tip: 'Exam Tip',
  question_issue: 'Question Issue',
  feedback: 'Feedback',
};

export function AdminCommentsTab({ comments, onNotify }: AdminCommentsTabProps) {
  const [filter, setFilter] = useState<'all' | 'unanswered' | 'question_issue' | 'pinned'>('all');
  const [search, setSearch] = useState('');
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const unansweredCount = useMemo(
    () => comments.filter((c) => !c.facultyReply?.trim()).length,
    [comments]
  );
  const issueCount = useMemo(
    () => comments.filter((c) => c.category === 'question_issue').length,
    [comments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return comments.filter((c) => {
      if (filter === 'unanswered' && c.facultyReply?.trim()) return false;
      if (filter === 'question_issue' && c.category !== 'question_issue') return false;
      if (filter === 'pinned' && !c.isPinned) return false;
      if (q) {
        const hay = `${c.authorName} ${c.scopeTitle} ${c.body} ${c.facultyReply}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [comments, filter, search]);

  const handleSaveReply = async (comment: TestComment) => {
    setSavingId(comment.id);
    try {
      await replyOrPinCommentAdmin({
        commentId: comment.id,
        facultyReply: replyDraft,
        isPinned: comment.isPinned,
        targetLabel: `${comment.scopeTitle} · ${comment.authorName}`,
      });
      onNotify(replyDraft.trim() ? 'Verified Educator reply published.' : 'Reply cleared.');
      setReplyingId(null);
      setReplyDraft('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save reply.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePin = async (comment: TestComment) => {
    setSavingId(comment.id);
    try {
      await replyOrPinCommentAdmin({
        commentId: comment.id,
        facultyReply: comment.facultyReply || '',
        isPinned: !comment.isPinned,
        targetLabel: `${comment.scopeTitle} · ${comment.authorName}`,
      });
      onNotify(comment.isPinned ? 'Comment unpinned.' : 'Comment pinned to top.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update pin state.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (comment: TestComment) => {
    try {
      await deleteTestComment(comment.id, true, `${comment.scopeTitle} · ${comment.authorName}`);
      setConfirmDeleteId(null);
      onNotify('Comment removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete comment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Learner Comments &amp; Doubt Desk</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Reply officially as Verified Educator (your admin role stays private to customers), pin helpful tips, or remove spam.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
          <span>Total: <strong className="text-slate-900">{comments.length}</strong></span>
          <span>Needs Reply: <strong className="text-[#D97706]">{unansweredCount}</strong></span>
          <span>Question Issues: <strong className="text-[#DC2626]">{issueCount}</strong></span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
          {[
            { id: 'all', label: `All (${comments.length})` },
            { id: 'unanswered', label: `Needs Reply (${unansweredCount})` },
            { id: 'question_issue', label: `Question Issues (${issueCount})` },
            { id: 'pinned', label: 'Pinned' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search comments, tests, learners..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Comment List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No comments match this filter</p>
            <p className="text-xs text-slate-500">
              Learner doubts, exam tips, and question issue reports will appear here in real time.
            </p>
          </div>
        ) : (
          filtered.map((c) => {
            const isReplying = replyingId === c.id;
            return (
              <div key={c.id} className="p-5 space-y-3 hover:bg-slate-50/50">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900">{c.authorName}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-[#1D4ED8]">
                        {CATEGORY_LABELS[c.category] || 'Discussion'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600 truncate max-w-[260px]">
                        {c.scopeType === 'exam' ? 'Exam' : 'Mock Test'}: <strong>{c.scopeTitle}</strong>
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-400">{formatDateShort(c.createdAt)}</span>
                      {c.isPinned && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-[#D97706]">Pinned</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {c.body}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => {
                        setReplyingId(isReplying ? null : c.id);
                        setReplyDraft(c.facultyReply || '');
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                    >
                      {c.facultyReply ? 'Edit Reply' : 'Reply'}
                    </button>
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => void handleTogglePin(c)}
                      title={c.isPinned ? 'Unpin comment' : 'Pin comment'}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        c.isPinned
                          ? 'bg-amber-50 border-amber-200 text-[#D97706]'
                          : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === c.id ? (
                      <div className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-red-50 border border-red-200 rounded-lg">
                        <button
                          type="button"
                          onClick={() => void handleDelete(c)}
                          className="font-semibold text-[#DC2626] cursor-pointer"
                        >
                          Confirm
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-slate-600 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded-lg cursor-pointer"
                        title="Delete comment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {c.facultyReply && !isReplying && (
                  <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-slate-800 space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-[#059669]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Published Educator Reply
                    </p>
                    <p className="leading-relaxed whitespace-pre-wrap">{c.facultyReply}</p>
                  </div>
                )}

                {isReplying && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Write a clear, helpful reply (displayed publicly as 'Verified Educator Reply')..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyingId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingId === c.id}
                        onClick={() => void handleSaveReply(c)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {savingId === c.id ? 'Saving...' : 'Publish Educator Reply'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
