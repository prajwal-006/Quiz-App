import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Edit3,
  MessageSquare,
  Pin,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import {
  createTestComment,
  deleteTestComment,
  subscribeToScopeComments,
  toggleCommentHelpful,
  updateOwnTestComment,
} from '../lib/platformService';
import { validateHumanFormSubmission } from '../lib/botGuard';
import {
  formatDateShort,
  type CommentCategory,
  type LegalSectionId,
  type TestComment,
} from '../types/platform';

interface TestCommentsSectionProps {
  scopeType: 'exam' | 'test';
  scopeId: string;
  scopeTitle: string;
  user: User | null;
  displayName?: string;
  onSignIn: () => void;
  onOpenLegal?: (section: LegalSectionId) => void;
}

const CATEGORY_OPTIONS: { id: CommentCategory; label: string; placeholder: string }[] = [
  {
    id: 'doubt',
    label: 'Doubt',
    placeholder: 'Ask a concept doubt, shortcut trick, or syllabus question...',
  },
  {
    id: 'tip',
    label: 'Exam Tip',
    placeholder: 'Share a time-management strategy or cut-off tip with fellow learners...',
  },
  {
    id: 'question_issue',
    label: 'Question Issue',
    placeholder: 'Report a typo, calculation mismatch, or unclear explanation (mention Q no.)...',
  },
  {
    id: 'feedback',
    label: 'Feedback',
    placeholder: 'Share how you found the difficulty level or topic coverage...',
  },
];

const CATEGORY_LABEL_MAP: Record<CommentCategory, string> = {
  doubt: 'Doubt',
  tip: 'Exam Tip',
  question_issue: 'Question Issue',
  feedback: 'Feedback',
};

const LIKED_STORAGE_KEY = 'scorevault_liked_comments_v1';

function loadLikedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveLikedIds(ids: Set<string>) {
  try {
    localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-250)));
  } catch {
    // Ignore storage quota errors
  }
}

export function TestCommentsSection({
  scopeType,
  scopeId,
  scopeTitle,
  user,
  displayName,
  onSignIn,
  onOpenLegal,
}: TestCommentsSectionProps) {
  const [comments, setComments] = useState<TestComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState<'all' | CommentCategory>('all');
  const [draftBody, setDraftBody] = useState('');
  const [draftCategory, setDraftCategory] = useState<CommentCategory>('doubt');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => loadLikedIds());

  // Inline edit state for author's own comments
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editCategory, setEditCategory] = useState<CommentCategory>('doubt');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [honeypotValue, setHoneypotValue] = useState('');
  const [formOpenedAtMs, setFormOpenedAtMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToScopeComments(scopeType, scopeId, (list) => {
      setComments(list);
      setLoading(false);
    });
    return () => unsub();
  }, [scopeType, scopeId]);

  const filteredComments = useMemo(() => {
    if (filterCategory === 'all') return comments;
    return comments.filter((c) => c.category === filterCategory);
  }, [comments, filterCategory]);

  const activeCategoryMeta =
    CATEGORY_OPTIONS.find((c) => c.id === draftCategory) ?? CATEGORY_OPTIONS[0];

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onSignIn();
      return;
    }
    const trimmed = draftBody.trim();
    if (trimmed.length < 2) {
      setError('Please write at least 2 characters before posting.');
      return;
    }
    const humanCheck = validateHumanFormSubmission({
      honeypotValue,
      formOpenedAtMs,
      minFillMs: 1200,
    });
    if (!humanCheck.ok) {
      setError(humanCheck.reason || 'Please review your comment and try again.');
      return;
    }
    setPosting(true);
    setError(null);
    try {
      await createTestComment({
        scopeType,
        scopeId,
        scopeTitle,
        authorUid: user.uid,
        authorName: displayName || user.displayName || user.email?.split('@')[0] || 'Learner',
        category: draftCategory,
        body: trimmed,
      });
      setDraftBody('');
      setFormOpenedAtMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment. Please try again.');
    } finally {
      setPosting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editBody.trim();
    if (trimmed.length < 2) return;
    setSavingEdit(true);
    try {
      await updateOwnTestComment(commentId, trimmed, editCategory);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update comment.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteTestComment(commentId, false);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete comment.');
    }
  };

  const handleToggleHelpful = async (comment: TestComment) => {
    if (!user) {
      onSignIn();
      return;
    }
    const alreadyLiked = likedIds.has(comment.id);
    const delta: 1 | -1 = alreadyLiked ? -1 : 1;
    if (alreadyLiked && comment.helpfulCount <= 0) return;

    const next = new Set(likedIds);
    if (alreadyLiked) next.delete(comment.id);
    else next.add(comment.id);
    setLikedIds(next);
    saveLikedIds(next);

    try {
      await toggleCommentHelpful(comment.id, delta);
    } catch {
      // Revert optimistic local state if update fails
      setLikedIds(likedIds);
      saveLikedIds(likedIds);
    }
  };

  return (
    <section
      aria-label="Learner discussions and comments"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-6 print:hidden"
    >
      {/* Header & Interactive Category Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#1D4ED8]" />
            Learner Discussions &amp; Comments
            <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
              ({comments.length})
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Ask doubts, share exam tips, or report question errors on {scopeTitle}.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              filterCategory === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All
          </button>
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                filterCategory === cat.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      {user ? (
        <form onSubmit={(e) => void handlePost(e)} className="space-y-3 relative">
          {/* Silent anti-bot honeypot field (invisible to humans) */}
          <div aria-hidden="true" className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden">
            <label htmlFor="comment-website-field">Website</label>
            <input
              id="comment-website-field"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={honeypotValue}
              onChange={(e) => setHoneypotValue(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-medium mr-1">Topic:</span>
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setDraftCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold border transition-colors cursor-pointer ${
                    draftCategory === cat.id
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {draftBody.length}/1000
            </span>
          </div>

          <textarea
            rows={3}
            maxLength={1000}
            value={draftBody}
            onChange={(e) => {
              setDraftBody(e.target.value);
              if (error) setError(null);
            }}
            placeholder={activeCategoryMeta.placeholder}
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 focus:bg-white border border-slate-200 focus:border-[#1D4ED8] rounded-lg focus:outline-none transition-colors resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              Keep discussions respectful and exam-focused. By posting, you follow our{' '}
              {onOpenLegal ? (
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="text-[#1D4ED8] hover:underline font-medium cursor-pointer"
                >
                  Terms &amp; Community Guidelines
                </button>
              ) : (
                'Terms & Community Guidelines'
              )}
              .
            </p>
            <button
              type="submit"
              disabled={posting || draftBody.trim().length < 2}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {posting ? 'Posting...' : 'Post Comment'}
            </button>
          </div>
        </form>
      ) : (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Sign in to ask doubts, share tips, and get verified educator replies on this exam.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign in to Comment
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Comment Thread List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : filteredComments.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
          {comments.length === 0
            ? 'No comments yet. Be the first to ask a doubt or share a preparation tip!'
            : 'No comments in this category yet.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredComments.map((c) => {
            const isOwner = Boolean(user && user.uid === c.authorUid);
            const isLiked = likedIds.has(c.id);
            const isEditing = editingId === c.id;

            return (
              <article key={c.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-semibold text-xs flex items-center justify-center shrink-0">
                      {c.authorName.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-semibold text-slate-900 truncate max-w-[180px]">
                          {c.authorName}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-medium text-[#1D4ED8]">
                          {CATEGORY_LABEL_MAP[c.category] || 'Discussion'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-400">{formatDateShort(c.createdAt)}</span>
                        {c.isPinned && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#D97706]">
                              <Pin className="w-3 h-3" />
                              Pinned
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {isOwner && !isEditing && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c.id);
                          setEditBody(c.body);
                          setEditCategory(c.category);
                        }}
                        className="p-1.5 text-slate-400 hover:text-[#1D4ED8] rounded-md cursor-pointer"
                        title="Edit comment"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === c.id ? (
                        <div className="inline-flex items-center gap-1 text-[11px] bg-red-50 border border-red-200 rounded-md px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => void handleDelete(c.id)}
                            className="font-semibold text-[#DC2626] cursor-pointer"
                          >
                            Delete
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded-md cursor-pointer"
                          title="Delete comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="pl-10 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {CATEGORY_OPTIONS.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setEditCategory(cat.id)}
                          className={`px-2 py-0.5 rounded font-semibold border cursor-pointer ${
                            editCategory === cat.id
                              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit || editBody.trim().length < 2}
                        onClick={() => void handleSaveEdit(c.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        {savingEdit ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="pl-10 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {c.body}
                  </p>
                )}

                {/* Official Educator Reply (Never exposes Admin / Sub-Admin titles to learners) */}
                {c.facultyReply && (
                  <div className="ml-10 p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Educator Reply
                      {c.facultyRepliedAt && (
                        <span className="font-normal text-emerald-700/70">
                          · {formatDateShort(c.facultyRepliedAt)}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                      {c.facultyReply}
                    </p>
                  </div>
                )}

                <div className="pl-10 pt-0.5 flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleToggleHelpful(c)}
                    className={`inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                      isLiked ? 'text-[#1D4ED8] font-semibold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Helpful
                    <span className="font-mono tabular-nums">({c.helpfulCount || 0})</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
