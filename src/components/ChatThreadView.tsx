import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  Flag,
  Image as ImageIcon,
  Lock,
  Mic,
  MoreVertical,
  Phone,
  PhoneOff,
  Reply,
  Send,
  ShieldBan,
  Smile,
  Square,
  ThumbsUp,
  Video,
  X,
} from 'lucide-react';
import type {
  ChatBlockRecord,
  ChatMessage,
  FollowRelation,
  UserAccount,
} from '../types/streamwilly';
import {
  formatRelativeTimeShort,
  getChatAccessStatus,
  isFollowing,
} from '../utils/chatLogic';

interface ChatThreadViewProps {
  currentUser: UserAccount;
  peer: UserAccount;
  follows: FollowRelation[];
  messages: ChatMessage[];
  blocks: ChatBlockRecord[];
  onBack: () => void;
  onToggleFollow: (peerId: string) => void;
  onMessagesUpdated: () => void;
  onShowToast: (msg: string) => void;
}

const QUICK_EMOJIS = ['😀', '🔥', '❤️', '🎬', '😂', '👏', '🙌', '💯'];

export const ChatThreadView: React.FC<ChatThreadViewProps> = ({
  currentUser,
  peer,
  follows,
  messages,
  blocks,
  onBack,
  onToggleFollow,
  onMessagesUpdated,
  onShowToast,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartedAtRef = useRef<number>(0);

  const [textInput, setTextInput] = useState('');
  const [showEmojiStrip, setShowEmojiStrip] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [activeCallMode, setActiveCallMode] = useState<null | 'voice' | 'video'>(
    null
  );

  const accessStatus = getChatAccessStatus({
    currentUserId: currentUser.id,
    peer,
    follows,
    blocks,
    currentUserAllowsMutualChats: currentUser.allowMutualChats,
  });

  const conversationMessages = useMemo(() => {
    return messages
      .filter(
        (m) =>
          (m.senderId === currentUser.id && m.recipientId === peer.id) ||
          (m.senderId === peer.id && m.recipientId === currentUser.id)
      )
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }, [messages, currentUser.id, peer.id]);

  // Mark incoming messages Read ("Seen")
  useEffect(() => {
    if (accessStatus !== 'mutual') return;
    const hasUnread = conversationMessages.some(
      (m) => m.recipientId === currentUser.id && !m.readByRecipient
    );
    if (!hasUnread) return;
    fetch('/api/chat/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, peerId: peer.id }),
    })
      .then(() => onMessagesUpdated())
      .catch(() => {});
  }, [accessStatus, conversationMessages, currentUser.id, peer.id, onMessagesUpdated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversationMessages.length, peerTyping]);

  const sendPayload = async (payload: {
    kind: ChatMessage['kind'];
    text?: string;
    mediaData?: string;
    voiceDurationSeconds?: number;
  }) => {
    if (accessStatus !== 'mutual') {
      setErrorMsg('Follow Back to Chat');
      return;
    }
    setErrorMsg(null);
    setSending(true);
    try {
      const resp = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          recipientId: peer.id,
          kind: payload.kind,
          text: payload.text || '',
          mediaData: payload.mediaData,
          voiceDurationSeconds: payload.voiceDurationSeconds,
          replyToMessageId: replyingTo?.id,
          replyToPreview: replyingTo?.text,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Message blocked for violating guidelines.');
        return;
      }
      setTextInput('');
      setReplyingTo(null);
      setShowEmojiStrip(false);
      onMessagesUpdated();

      // Trigger realistic peer typing indicator + Seen receipt for demo creators
      if (['usr-john', 'usr-mary', 'usr-kevin', 'usr-amina'].includes(peer.id)) {
        setPeerTyping(true);
        window.setTimeout(async () => {
          await fetch('/api/chat/peer-ack', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.id, peerId: peer.id }),
          }).catch(() => {});
          setPeerTyping(false);
          onMessagesUpdated();
        }, 1200);
      }
    } finally {
      setSending(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        sendPayload({ kind: 'photo', text: 'Sent a photo', mediaData: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleVoiceToggle = async () => {
    if (isRecordingVoice) {
      setIsRecordingVoice(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    recordStartedAtRef.current = Date.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const secs = Math.max(
          1,
          Math.round((Date.now() - recordStartedAtRef.current) / 1000)
        );
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            sendPayload({
              kind: 'voice',
              text: `Voice note (${secs}s)`,
              mediaData: reader.result,
              voiceDurationSeconds: secs,
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingVoice(true);
    } catch {
      // Fallback for browsers without mic permission
      sendPayload({
        kind: 'voice',
        text: 'Voice note (0:04)',
        voiceDurationSeconds: 4,
      });
    }
  };

  const handleBlockPeer = async () => {
    setShowMenu(false);
    await fetch('/api/chat/block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blockerId: currentUser.id, blockedId: peer.id }),
    });
    onShowToast(`Blocked ${peer.displayName}`);
    onMessagesUpdated();
  };

  const handleReportPeer = async () => {
    setShowMenu(false);
    await fetch('/api/chat/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reporterId: currentUser.id,
        reportedUserId: peer.id,
        reason: 'Harassment or inappropriate chat',
      }),
    });
    onShowToast(`Reported ${peer.displayName} to StreamWilly Safety`);
  };

  const onlineVisible = peer.showOnlineStatus && peer.online;
  const statusSubtitle = peer.showOnlineStatus
    ? peer.online
      ? 'Active now'
      : `Active ${formatRelativeTimeShort(peer.lastActiveAt)} ago`
    : `@${peer.username}`;

  const lastOutgoingReadId = [...conversationMessages]
    .reverse()
    .find((m) => m.senderId === currentUser.id && m.readByRecipient)?.id;

  const theyFollowMe = isFollowing(peer.id, currentUser.id, follows);
  const iFollowThem = isFollowing(currentUser.id, peer.id, follows);

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col max-w-2xl mx-auto">
      {/* Messenger Top Bar */}
      <header className="shrink-0 bg-[#121214] border-b border-white/10 px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Inbox"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-white shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative shrink-0">
            <img
              src={peer.avatarUrl}
              alt={peer.displayName}
              className="w-10 h-10 rounded-full object-cover bg-neutral-800"
            />
            {onlineVisible && (
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#121214]" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold text-white truncate">
              {peer.displayName}
            </h1>
            <p className="text-[11px] text-neutral-400 truncate">
              {statusSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={() => setActiveCallMode('voice')}
            aria-label="Voice call"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-[#0084FF]"
          >
            <Phone className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveCallMode('video')}
            aria-label="Video call"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-[#0084FF]"
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            aria-label="Chat options"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {showMenu && (
            <div className="absolute right-0 top-12 z-20 w-44 rounded-xl bg-[#1C1C1E] border border-white/15 shadow-xl py-1.5">
              <button
                type="button"
                onClick={handleBlockPeer}
                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-red-400 hover:bg-white/5 flex items-center gap-2"
              >
                <ShieldBan className="w-4 h-4" />
                <span>Block User</span>
              </button>
              <button
                type="button"
                onClick={handleReportPeer}
                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-amber-300 hover:bg-white/5 flex items-center gap-2"
              >
                <Flag className="w-4 h-4" />
                <span>Report Chat</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Locked / Follow Back Gate Banner */}
      {accessStatus !== 'mutual' && (
        <div className="shrink-0 bg-[#18181B] border-b border-white/10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-[#0084FF] shrink-0" />
            <p className="text-xs font-semibold text-neutral-200 truncate">
              {accessStatus === 'follow_back_required'
                ? 'Follow Back to Chat'
                : accessStatus === 'blocked'
                ? 'This conversation is blocked.'
                : 'Chats from mutual followers are turned off.'}
            </p>
          </div>
          {accessStatus === 'follow_back_required' && (
            <button
              type="button"
              onClick={() => onToggleFollow(peer.id)}
              className="min-h-[34px] px-3.5 rounded-xl bg-[#0084FF] text-white text-xs font-semibold shrink-0"
            >
              {theyFollowMe ? 'Follow Back' : iFollowThem ? 'Following' : 'Follow'}
            </button>
          )}
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3">
        {conversationMessages.length === 0 && (
          <div className="text-center py-8 space-y-2">
            <img
              src={peer.avatarUrl}
              alt={peer.displayName}
              className="w-16 h-16 rounded-full object-cover mx-auto border border-white/15"
            />
            <p className="font-display text-base font-bold text-white">
              {peer.displayName}
            </p>
            <p className="text-xs text-neutral-400">
              {accessStatus === 'mutual'
                ? 'You follow each other on StreamWilly. Say hello!'
                : 'Follow Back to Chat with this creator.'}
            </p>
          </div>
        )}

        {conversationMessages.map((msg) => {
          const isMine = msg.senderId === currentUser.id;
          const showSeen =
            isMine &&
            msg.id === lastOutgoingReadId &&
            currentUser.readReceipts &&
            peer.readReceipts;

          return (
            <div
              key={msg.id}
              onPointerDown={() => {
                longPressTimer.current = window.setTimeout(() => {
                  setReplyingTo(msg);
                }, 450);
              }}
              onPointerUp={() => {
                if (longPressTimer.current) {
                  clearTimeout(longPressTimer.current);
                  longPressTimer.current = null;
                }
              }}
              onPointerLeave={() => {
                if (longPressTimer.current) {
                  clearTimeout(longPressTimer.current);
                  longPressTimer.current = null;
                }
              }}
              className={`flex items-end gap-2 ${
                isMine ? 'justify-end' : 'justify-start'
              }`}
            >
              {!isMine && (
                <img
                  src={peer.avatarUrl}
                  alt={peer.displayName}
                  className="w-7 h-7 rounded-full object-cover shrink-0 mb-4"
                />
              )}

              <div
                className={`max-w-[76%] flex flex-col ${
                  isMine ? 'items-end' : 'items-start'
                }`}
              >
                {msg.replyToPreview && (
                  <div className="mb-1 px-2.5 py-1 rounded-xl bg-white/10 text-[11px] text-neutral-300 border-l-2 border-[#0084FF] max-w-full truncate">
                    Reply: {msg.replyToPreview}
                  </div>
                )}

                <div className="flex items-center gap-1.5 group">
                  {isMine && (
                    <button
                      type="button"
                      onClick={() => setReplyingTo(msg)}
                      aria-label="Reply to message"
                      className="opacity-70 hover:opacity-100 text-neutral-400 p-1"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div
                    className={`rounded-2xl px-3.5 py-2 text-sm leading-snug break-words ${
                      msg.kind === 'like'
                        ? 'bg-transparent text-3xl px-1 py-0'
                        : isMine
                        ? 'bg-[#0084FF] text-white rounded-br-sm'
                        : 'bg-[#262629] text-white rounded-bl-sm'
                    }`}
                  >
                    {msg.kind === 'photo' && msg.mediaUrl && (
                      <img
                        src={msg.mediaUrl}
                        alt="Shared attachment"
                        className="rounded-xl max-h-56 object-cover mb-1.5"
                      />
                    )}
                    {msg.kind === 'voice' ? (
                      <div className="flex items-center gap-2">
                        <Mic className="w-4 h-4 shrink-0" />
                        {msg.mediaUrl ? (
                          <audio
                            controls
                            src={msg.mediaUrl}
                            className="h-8 max-w-[190px]"
                          />
                        ) : (
                          <span>
                            Voice note · {msg.voiceDurationSeconds || 3}s
                          </span>
                        )}
                      </div>
                    ) : (
                      <span>{msg.text}</span>
                    )}
                  </div>

                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => setReplyingTo(msg)}
                      aria-label="Reply to message"
                      className="opacity-70 hover:opacity-100 text-neutral-400 p-1"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 mt-0.5 text-[10px] text-neutral-500">
                  <span>{formatRelativeTimeShort(msg.createdAt)}</span>
                  {isMine &&
                    (showSeen ? (
                      <span className="inline-flex items-center gap-0.5 text-[#0084FF] font-semibold">
                        <CheckCheck className="w-3 h-3" />
                        <span>Seen</span>
                      </span>
                    ) : (
                      <Check className="w-3 h-3 text-neutral-500" />
                    ))}
                </div>
              </div>
            </div>
          );
        })}

        {/* Animated Typing Indicator */}
        {peerTyping && (
          <div className="flex items-center gap-2">
            <img
              src={peer.avatarUrl}
              alt={peer.displayName}
              className="w-7 h-7 rounded-full object-cover"
            />
            <div className="rounded-2xl bg-[#262629] px-3.5 py-2 flex items-center gap-2">
              <span className="text-xs text-neutral-300">
                {peer.displayName.split(' ')[0]} is typing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 animate-bounce [animation-delay:300ms]" />
              </span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Bottom Composer */}
      <footer className="shrink-0 bg-[#121214] border-t border-white/10 p-2.5 space-y-2">
        {errorMsg && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-400">
            {errorMsg}
          </div>
        )}

        {replyingTo && (
          <div className="rounded-xl bg-white/5 px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-neutral-300">
            <span className="truncate">
              Replying to: <strong>{replyingTo.text}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              aria-label="Cancel reply"
              className="text-neutral-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {showEmojiStrip && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setTextInput((prev) => `${prev}${em}`)}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-lg flex items-center justify-center"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!textInput.trim()) return;
            sendPayload({ kind: 'text', text: textInput.trim() });
          }}
          className="flex items-center gap-1 w-full min-w-0"
        >
          <label
            aria-label="Camera photo"
            className="min-h-[38px] w-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#0084FF] cursor-pointer shrink-0"
          >
            <Camera className="w-[18px] h-[18px]" />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={accessStatus !== 'mutual'}
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </label>

          <label
            aria-label="Gallery photo"
            className="min-h-[38px] w-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#0084FF] cursor-pointer shrink-0"
          >
            <ImageIcon className="w-[18px] h-[18px]" />
            <input
              type="file"
              accept="image/*"
              disabled={accessStatus !== 'mutual'}
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            disabled={accessStatus !== 'mutual'}
            onClick={handleVoiceToggle}
            aria-label={isRecordingVoice ? 'Stop voice note' : 'Record voice note'}
            className={`min-h-[38px] w-8 rounded-full flex items-center justify-center shrink-0 ${
              isRecordingVoice
                ? 'bg-[#E50914] text-white'
                : 'hover:bg-white/10 text-[#0084FF]'
            }`}
          >
            {isRecordingVoice ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-[18px] h-[18px]" />
            )}
          </button>

          <div className="flex-1 min-w-0 flex items-center rounded-full bg-[#242526] border border-white/10 px-3 min-h-[40px]">
            <input
              type="text"
              value={textInput}
              disabled={accessStatus !== 'mutual' || sending}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={accessStatus === 'mutual' ? 'Aa' : 'Follow Back to Chat'}
              aria-label="Message input"
              className="flex-1 w-full bg-transparent text-sm text-white placeholder:text-neutral-400 focus:outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() => setShowEmojiStrip((v) => !v)}
              aria-label="Toggle emoji picker"
              className="text-[#0084FF] pl-1.5 shrink-0"
            >
              <Smile className="w-[18px] h-[18px]" />
            </button>
          </div>

          {textInput.trim() ? (
            <button
              type="submit"
              disabled={accessStatus !== 'mutual' || sending}
              aria-label="Send message"
              className="min-h-[38px] w-9 rounded-full bg-[#0084FF] hover:bg-[#0073e6] flex items-center justify-center text-white shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={accessStatus !== 'mutual' || sending}
              onClick={() => sendPayload({ kind: 'like', text: '👍' })}
              aria-label="Send thumbs up"
              className="min-h-[38px] w-9 rounded-full hover:bg-white/10 flex items-center justify-center text-[#0084FF] shrink-0"
            >
              <ThumbsUp className="w-5 h-5 fill-current" />
            </button>
          )}
        </form>
      </footer>

      {/* Voice / Video Call Modal */}
      {activeCallMode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-5"
        >
          <img
            src={peer.avatarUrl}
            alt={peer.displayName}
            className="w-24 h-24 rounded-full object-cover border-2 border-[#0084FF]"
          />
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-white">
              {peer.displayName}
            </h2>
            <p className="text-xs text-neutral-400">
              {activeCallMode === 'video' ? 'Video Calling...' : 'Voice Calling...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveCallMode(null)}
            className="min-h-[52px] min-w-[52px] rounded-full bg-[#E50914] text-white flex items-center justify-center"
            aria-label="End call"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
};
