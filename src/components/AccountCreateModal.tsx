import React, { useRef, useState } from 'react';
import { Camera, Upload, UserPlus, X } from 'lucide-react';
import type { UserAccount } from '../types/streamwilly';

interface AccountCreateModalProps {
  open: boolean;
  reasonPrompt?: string | null;
  onClose: () => void;
  onCreated: (user: UserAccount) => void;
}

const PRESET_AVATARS = [
  '/src/assets/images/poster_hollywood_action_1796499196891.jpg',
  '/src/assets/images/poster_nollywood_drama_1796499197675.jpg',
  '/src/assets/images/poster_bollywood_action_1796499197998.jpg',
  '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
];

export const AccountCreateModal: React.FC<AccountCreateModalProps> = ({
  open,
  reasonPrompt,
  onClose,
  onCreated,
}) => {
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(PRESET_AVATARS[0]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleImagePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      setError('Profile picture must be under 2.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const resp = await fetch('/api/social/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          bio: bio.trim(),
          avatarUrl,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.user) {
        setError(data.error || 'Could not create account.');
      } else {
        onCreated(data.user);
        setUsername('');
        setBio('');
        onClose();
      }
    } catch {
      setError('Network error creating account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Account"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#141414] border border-white/15 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#E50914]" />
            <h2 className="font-display text-lg font-bold text-white">
              Create Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create account dialog"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
          {reasonPrompt || 'Create Account to interact — post reels, like, comment, follow, and chat with mutual friends.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Avatar Upload or Camera */}
          <div className="flex items-center gap-4">
            <img
              src={avatarUrl}
              alt="Profile preview"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border-2 border-[#E50914] shrink-0 bg-neutral-900"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Camera</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImagePicked}
                className="sr-only"
                aria-label="Upload profile photo"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleImagePicked}
                className="sr-only"
                aria-label="Take profile photo with camera"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="account-username"
              className="block text-xs font-semibold text-neutral-300 mb-1"
            >
              Username
            </label>
            <input
              id="account-username"
              type="text"
              required
              minLength={2}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. willy_creator"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
            />
          </div>

          <div>
            <label
              htmlFor="account-bio"
              className="block text-xs font-semibold text-neutral-300 mb-1"
            >
              Bio
            </label>
            <textarea
              id="account-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell people what movies and reels you love..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white resize-none"
            />
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !username.trim()}
            className="w-full min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
};
