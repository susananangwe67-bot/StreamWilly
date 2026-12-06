import { useCallback, useEffect, useMemo, useState } from 'react';
import { Film, Flame, Home, User } from 'lucide-react';
import { AccountCreateModal } from './components/AccountCreateModal';
import { InterstitialAdModal } from './components/AdMobWidgets';
import { AdminView } from './components/AdminView';
import { ChatThreadView } from './components/ChatThreadView';
import { DownloadsView } from './components/DownloadsView';
import { FunZoneView } from './components/FunZoneView';
import { HomeView } from './components/HomeView';
import { InboxView } from './components/InboxView';
import { MoviePlayerView } from './components/MoviePlayerView';
import { MoviesHubView } from './components/MoviesHubView';
import { NotificationsModal } from './components/NotificationsModal';
import { OfflineIndicator } from './components/PWAInstallControls';
import { ProfileView } from './components/ProfileView';
import { SearchView } from './components/SearchView';
import { SeriesView } from './components/SeriesView';
import { SettingsView } from './components/SettingsView';
import { SoonView } from './components/SoonView';
import type {
  AdConfig,
  CategoryKey,
  ChatBlockRecord,
  ChatMessage,
  ChatThreadMeta,
  ContinueWatchingEntry,
  DownloadEntry,
  Episode,
  FollowRelation,
  LocalAd,
  MovieItem,
  PrivateNotification,
  ReelItem,
  SeriesItem,
  UserAccount,
} from './types/streamwilly';
import { DEFAULT_AD_CONFIG, shouldShowInterstitial } from './utils/adsEngine';
import { buildMutualInboxThreads } from './utils/chatLogic';

type PrimaryTab = 'home' | 'movies' | 'funzone' | 'profile';
type ScreenMode =
  | { kind: 'tab'; tab: PrimaryTab }
  | { kind: 'movie'; movieId: string }
  | { kind: 'series'; seriesId: string; episodeId?: string }
  | { kind: 'search' }
  | { kind: 'downloads' }
  | { kind: 'soon' }
  | { kind: 'settings' }
  | { kind: 'inbox' }
  | { kind: 'chat'; peerId: string }
  | { kind: 'admin' };

const STORAGE_WATCH_LATER = 'streamwilly_watch_later_v1';
const STORAGE_DOWNLOADS = 'streamwilly_downloads_v1';
const STORAGE_CONTINUE = 'streamwilly_continue_watching_v1';
const STORAGE_REMINDERS = 'streamwilly_reminders_v1';
const STORAGE_USER_ACCOUNT = 'streamwilly_user_account_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      return { kind: 'admin' };
    }
    return { kind: 'tab', tab: 'home' };
  });

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [adConfig, setAdConfig] = useState<AdConfig>(DEFAULT_AD_CONFIG);
  const [youtubeApiConfigured, setYoutubeApiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  // Social / FunZone / Messenger state
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() =>
    readJsonStorage<UserAccount | null>(STORAGE_USER_ACCOUNT, null)
  );
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [follows, setFollows] = useState<FollowRelation[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [notifications, setNotifications] = useState<PrivateNotification[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatBlocks, setChatBlocks] = useState<ChatBlockRecord[]>([]);
  const [chatThreadMeta, setChatThreadMeta] = useState<ChatThreadMeta[]>([]);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalReason, setAccountModalReason] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('All');
  const [watchLaterIds, setWatchLaterIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_WATCH_LATER, [])
  );
  const [downloads, setDownloads] = useState<DownloadEntry[]>(() =>
    readJsonStorage(STORAGE_DOWNLOADS, [])
  );
  const [continueWatching, setContinueWatching] =
    useState<ContinueWatchingEntry | null>(() =>
      readJsonStorage(STORAGE_CONTINUE, null)
    );
  const [remindedIds, setRemindedIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_REMINDERS, [])
  );

  // Settings preferences
  const [videoQuality, setVideoQuality] = useState('Auto (Recommended)');
  const [language, setLanguage] = useState('English');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [isLandscapePlayer, setIsLandscapePlayer] = useState(false);

  // AdMob Interstitial tracking (max 1 per 3 mins; triggers on Home->Player or after 2 movies)
  const [moviesWatchedCount, setMoviesWatchedCount] = useState(0);
  const [lastInterstitialAt, setLastInterstitialAt] = useState<number | null>(
    null
  );
  const [pendingInterstitialAction, setPendingInterstitialAction] = useState<
    (() => void) | null
  >(null);

  const fetchCatalog = useCallback(async () => {
    try {
      const resp = await fetch('/api/catalog');
      if (!resp.ok) return;
      const data = await resp.json();
      setMovies(data.movies || []);
      setSeries(data.series || []);
      setLocalAds(data.localAds || []);
      setAdConfig(data.adConfig || DEFAULT_AD_CONFIG);
      setYoutubeApiConfigured(Boolean(data.youtubeApiConfigured));
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSocialState = useCallback(async (userIdOverride?: string | null) => {
    const uid = userIdOverride !== undefined ? userIdOverride : currentUser?.id;
    const qs = uid ? `?userId=${encodeURIComponent(uid)}` : '';
    try {
      const resp = await fetch(`/api/social/state${qs}`);
      if (!resp.ok) return;
      const data = await resp.json();
      const loadedUsers: UserAccount[] = data.users || [];
      setUsers(loadedUsers);
      setFollows(data.follows || []);
      setReels(data.reels || []);
      setNotifications(data.notifications || []);
      setChatMessages(data.chatMessages || []);
      setChatBlocks(data.chatBlocks || []);
      setChatThreadMeta(data.chatThreadMeta || []);

      // Keep local currentUser synced with server record if present
      if (uid) {
        const matched = loadedUsers.find((u) => u.id === uid);
        if (matched) {
          setCurrentUser(matched);
          localStorage.setItem(STORAGE_USER_ACCOUNT, JSON.stringify(matched));
        }
      }
    } catch {
      // ignore transient poll errors
    }
  }, [currentUser?.id]);

  useEffect(() => {
    fetchCatalog();
    fetchSocialState();
  }, [fetchCatalog, fetchSocialState]);

  // Sync URL with /admin route
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/admin') {
        setScreen({ kind: 'admin' });
      } else {
        setScreen({ kind: 'tab', tab: 'home' });
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (next: ScreenMode) => {
    if (next.kind === 'admin' && window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    } else if (next.kind !== 'admin' && window.location.pathname === '/admin') {
      window.history.pushState({}, '', '/');
    }
    setIsLandscapePlayer(false);
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  const handleRequireAccount = (reason: string) => {
    setAccountModalReason(reason);
    setAccountModalOpen(true);
  };

  const handleAccountCreated = (user: UserAccount) => {
    setCurrentUser(user);
    localStorage.setItem(STORAGE_USER_ACCOUNT, JSON.stringify(user));
    setAccountModalOpen(false);
    setAccountModalReason(null);
    showToast(`Welcome, @${user.username}!`);
    fetchSocialState(user.id);
  };

  const handleToggleFollow = async (targetUserId: string) => {
    if (!currentUser) {
      handleRequireAccount('Create Account to interact');
      return;
    }
    const resp = await fetch('/api/social/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        followerId: currentUser.id,
        followingId: targetUserId,
      }),
    });
    const data = await resp.json();
    if (resp.ok) {
      if (data.mutual) {
        showToast('Mutual follow! Chat is now unlocked.');
      } else if (data.following) {
        showToast('Followed creator.');
      } else {
        showToast('Unfollowed.');
      }
      fetchSocialState(currentUser.id);
    }
  };

  const handleMarkNotificationsRead = async () => {
    if (!currentUser) return;
    await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id }),
    });
    fetchSocialState(currentUser.id);
  };

  const handleUpdateChatPrivacy = async (patch: {
    allowMutualChats?: boolean;
    showOnlineStatus?: boolean;
    readReceipts?: boolean;
  }) => {
    if (!currentUser) {
      handleRequireAccount('Create Account to interact');
      return;
    }
    const resp = await fetch(
      `/api/social/users/${encodeURIComponent(currentUser.id)}/settings`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }
    );
    const data = await resp.json();
    if (resp.ok && data.user) {
      setCurrentUser(data.user);
      localStorage.setItem(STORAGE_USER_ACCOUNT, JSON.stringify(data.user));
      showToast('Chat privacy updated');
      fetchSocialState(data.user.id);
    }
  };

  const handleToggleMuteThread = async (peerId: string, nextMuted: boolean) => {
    if (!currentUser) return;
    await fetch('/api/chat/thread', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser.id,
        peerId,
        muted: nextMuted,
      }),
    });
    showToast(nextMuted ? 'Chat muted' : 'Chat unmuted');
    fetchSocialState(currentUser.id);
  };

  const handleDeleteThread = async (peerId: string) => {
    if (!currentUser) return;
    await fetch('/api/chat/thread', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser.id,
        peerId,
        deleteThread: true,
      }),
    });
    showToast('Chat deleted from Inbox');
    fetchSocialState(currentUser.id);
  };

  const openMovieWithAdGate = (movie: MovieItem, fromHome: boolean) => {
    fetch(`/api/movies/${encodeURIComponent(movie.id)}/view`, {
      method: 'POST',
    }).catch(() => {});

    const now = Date.now();
    const shouldFire = shouldShowInterstitial({
      adsEnabled: adConfig.adsEnabled,
      trigger: fromHome ? 'home_to_player' : 'after_movie',
      moviesWatchedCount,
      lastInterstitialAt,
      now,
    });

    const proceed = () => {
      navigateTo({ kind: 'movie', movieId: movie.id });
    };

    if (shouldFire) {
      setLastInterstitialAt(now);
      setPendingInterstitialAction(() => proceed);
    } else {
      proceed();
    }
  };

  const handleMovieEnded = () => {
    const nextCount = moviesWatchedCount + 1;
    setMoviesWatchedCount(nextCount);
    const now = Date.now();
    if (
      shouldShowInterstitial({
        adsEnabled: adConfig.adsEnabled,
        trigger: 'after_movie',
        moviesWatchedCount: nextCount,
        lastInterstitialAt,
        now,
      })
    ) {
      setLastInterstitialAt(now);
      setMoviesWatchedCount(0);
      setPendingInterstitialAction(() => () => {});
    }
  };

  const handleToggleWatchLater = (movieId: string) => {
    setWatchLaterIds((prev) => {
      const exists = prev.includes(movieId);
      const next = exists
        ? prev.filter((id) => id !== movieId)
        : [movieId, ...prev];
      localStorage.setItem(STORAGE_WATCH_LATER, JSON.stringify(next));
      showToast(exists ? 'Removed from Watch Later' : 'Added to Watch Later');
      return next;
    });
  };

  const handleToggleDownloadMovie = (movie: MovieItem) => {
    setDownloads((prev) => {
      const exists = prev.some((d) => d.id === movie.id);
      const next = exists
        ? prev.filter((d) => d.id !== movie.id)
        : [
            {
              id: movie.id,
              kind: 'movie',
              title: movie.title,
              subtitle: `${movie.year} · ${movie.category}`,
              youtubeId: movie.youtubeId,
              posterUrl: movie.posterUrl,
              durationLabel: movie.durationLabel,
              savedAt: new Date().toISOString(),
            } satisfies DownloadEntry,
            ...prev,
          ];
      localStorage.setItem(STORAGE_DOWNLOADS, JSON.stringify(next));
      showToast(exists ? 'Removed from Downloads' : 'Saved to Downloads');
      return next;
    });
  };

  const handleToggleDownloadEpisode = (
    ser: SeriesItem,
    seasonNumber: number,
    ep: Episode
  ) => {
    setDownloads((prev) => {
      const exists = prev.some((d) => d.id === ep.id);
      const next = exists
        ? prev.filter((d) => d.id !== ep.id)
        : [
            {
              id: ep.id,
              kind: 'episode',
              title: `${ser.title} · S${seasonNumber} E${ep.episodeNumber}`,
              subtitle: ep.title,
              youtubeId: ep.youtubeId,
              posterUrl: ep.thumbnailUrl || ser.backdropUrl,
              durationLabel: ep.durationLabel,
              savedAt: new Date().toISOString(),
              seriesId: ser.id,
              seasonNumber,
              episodeId: ep.id,
            } satisfies DownloadEntry,
            ...prev,
          ];
      localStorage.setItem(STORAGE_DOWNLOADS, JSON.stringify(next));
      showToast(exists ? 'Removed episode download' : 'Episode saved to Downloads');
      return next;
    });
  };

  const handleSaveSeriesProgress = (entry: ContinueWatchingEntry) => {
    setContinueWatching(entry);
    try {
      localStorage.setItem(STORAGE_CONTINUE, JSON.stringify(entry));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleToggleRemind = (id: string) => {
    setRemindedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      localStorage.setItem(STORAGE_REMINDERS, JSON.stringify(next));
      return next;
    });
  };

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const unreadChatCount = useMemo(() => {
    if (!currentUser) return 0;
    const threads = buildMutualInboxThreads({
      currentUser,
      users,
      follows,
      messages: chatMessages,
      blocks: chatBlocks,
      threadMeta: chatThreadMeta,
    });
    return threads.reduce((sum, t) => sum + t.unreadCount, 0);
  }, [currentUser, users, follows, chatMessages, chatBlocks, chatThreadMeta]);

  if (screen.kind === 'admin') {
    return (
      <AdminView
        onExitAdmin={() => navigateTo({ kind: 'tab', tab: 'home' })}
        onCatalogMutated={() => {
          fetchCatalog();
          fetchSocialState();
        }}
      />
    );
  }

  const activeMovie =
    screen.kind === 'movie'
      ? movies.find((m) => m.id === screen.movieId) || movies[0]
      : null;

  const activeSeries =
    screen.kind === 'series'
      ? series.find((s) => s.id === screen.seriesId) || series[0]
      : null;

  const activeChatPeer =
    screen.kind === 'chat'
      ? users.find((u) => u.id === screen.peerId) || null
      : null;

  const activeTab: PrimaryTab | null =
    screen.kind === 'tab' ? screen.tab : null;

  const hideBottomNav = isLandscapePlayer || screen.kind === 'chat';

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      {loading ? (
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center space-y-2">
            <span className="font-display text-2xl font-extrabold text-white">
              Stream<span className="text-[#E50914]">WILLY</span>
            </span>
            <p className="text-xs text-neutral-400">Loading catalog...</p>
          </div>
        </div>
      ) : (
        <main>
          {screen.kind === 'tab' && screen.tab === 'home' && (
            <HomeView
              movies={movies}
              series={series}
              localAds={localAds}
              adConfig={adConfig}
              selectedCategory={selectedCategory}
              continueWatching={continueWatching}
              unreadNotificationCount={unreadNotificationCount}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSelectMovie={(m) => openMovieWithAdGate(m, true)}
              onSelectSeries={(s, episodeId) =>
                navigateTo({ kind: 'series', seriesId: s.id, episodeId })
              }
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'movies' && (
            <MoviesHubView
              movies={movies}
              series={series}
              selectedCategory={selectedCategory}
              unreadNotificationCount={unreadNotificationCount}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSelectMovie={(m) => openMovieWithAdGate(m, true)}
              onSelectSeries={(s) =>
                navigateTo({ kind: 'series', seriesId: s.id })
              }
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'funzone' && (
            <FunZoneView
              reels={reels}
              currentUser={currentUser}
              follows={follows}
              unreadNotificationCount={unreadNotificationCount}
              onRequireAccount={handleRequireAccount}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onToggleFollow={handleToggleFollow}
              onReelMutated={() => fetchSocialState()}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              users={users}
              follows={follows}
              unreadNotificationCount={unreadNotificationCount}
              unreadChatCount={unreadChatCount}
              downloadsCount={downloads.length}
              watchLaterCount={watchLaterIds.length}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onOpenInbox={() => navigateTo({ kind: 'inbox' })}
              onOpenSettings={() => navigateTo({ kind: 'settings' })}
              onOpenDownloads={() => navigateTo({ kind: 'downloads' })}
              onOpenWatchLater={() => navigateTo({ kind: 'soon' })}
              onRequireAccount={handleRequireAccount}
              onToggleFollow={handleToggleFollow}
              onOpenChatWith={(peer) =>
                navigateTo({ kind: 'chat', peerId: peer.id })
              }
            />
          )}

          {screen.kind === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              unreadChatCount={unreadChatCount}
              downloadsCount={downloads.length}
              videoQuality={videoQuality}
              language={language}
              notificationsEnabled={notificationsEnabled}
              onBack={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenInbox={() => navigateTo({ kind: 'inbox' })}
              onRequireAccount={handleRequireAccount}
              onUpdateChatPrivacy={handleUpdateChatPrivacy}
              onOpenDownloads={() => navigateTo({ kind: 'downloads' })}
              onOpenAdmin={() => navigateTo({ kind: 'admin' })}
              onChangeVideoQuality={(q) => {
                setVideoQuality(q);
                showToast(`Video quality set to ${q}`);
              }}
              onChangeLanguage={(lang) => {
                setLanguage(lang);
                showToast(`Language changed to ${lang}`);
              }}
              onToggleNotifications={() => {
                setNotificationsEnabled((prev) => {
                  const next = !prev;
                  showToast(`Notifications ${next ? 'enabled' : 'muted'}`);
                  return next;
                });
              }}
              onLogout={() => {
                localStorage.removeItem(STORAGE_USER_ACCOUNT);
                setCurrentUser(null);
                setNotifications([]);
                setChatMessages([]);
                showToast('Signed out of profile');
                navigateTo({ kind: 'tab', tab: 'home' });
              }}
            />
          )}

          {screen.kind === 'inbox' && (
            <InboxView
              currentUser={currentUser}
              users={users}
              follows={follows}
              chatMessages={chatMessages}
              chatBlocks={chatBlocks}
              chatThreadMeta={chatThreadMeta}
              onBack={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onRequireAccount={handleRequireAccount}
              onOpenThread={(peer) =>
                navigateTo({ kind: 'chat', peerId: peer.id })
              }
              onToggleFollow={handleToggleFollow}
              onToggleMuteThread={handleToggleMuteThread}
              onDeleteThread={handleDeleteThread}
            />
          )}

          {screen.kind === 'chat' && currentUser && activeChatPeer && (
            <ChatThreadView
              currentUser={currentUser}
              peer={activeChatPeer}
              follows={follows}
              messages={chatMessages}
              blocks={chatBlocks}
              onBack={() => navigateTo({ kind: 'inbox' })}
              onToggleFollow={handleToggleFollow}
              onMessagesUpdated={() => fetchSocialState(currentUser.id)}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'search' && (
            <SearchView
              movies={movies}
              series={series}
              youtubeApiConfigured={youtubeApiConfigured}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onSelectMovie={(m) => openMovieWithAdGate(m, false)}
              onSelectSeries={(s) =>
                navigateTo({ kind: 'series', seriesId: s.id })
              }
            />
          )}

          {screen.kind === 'downloads' && (
            <DownloadsView
              downloads={downloads}
              onPlayDownload={(entry) => {
                if (entry.kind === 'episode' && entry.seriesId) {
                  navigateTo({
                    kind: 'series',
                    seriesId: entry.seriesId,
                    episodeId: entry.episodeId,
                  });
                } else {
                  const found = movies.find((m) => m.id === entry.id);
                  if (found) openMovieWithAdGate(found, false);
                }
              }}
              onRemoveDownload={(id) => {
                setDownloads((prev) => {
                  const next = prev.filter((d) => d.id !== id);
                  localStorage.setItem(STORAGE_DOWNLOADS, JSON.stringify(next));
                  return next;
                });
              }}
            />
          )}

          {screen.kind === 'soon' && (
            <SoonView
              watchLaterIds={watchLaterIds}
              movies={movies}
              series={series}
              remindedIds={remindedIds}
              onToggleRemind={handleToggleRemind}
              onSelectMovie={(m) => openMovieWithAdGate(m, false)}
              onRemoveWatchLater={handleToggleWatchLater}
            />
          )}

          {screen.kind === 'movie' && activeMovie && (
            <MoviePlayerView
              movie={activeMovie}
              relatedMovies={movies
                .filter((m) => m.id !== activeMovie.id)
                .slice(0, 8)}
              adConfig={adConfig}
              isInWatchLater={watchLaterIds.includes(activeMovie.id)}
              isDownloaded={downloads.some((d) => d.id === activeMovie.id)}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onToggleWatchLater={handleToggleWatchLater}
              onToggleDownload={handleToggleDownloadMovie}
              onSelectRelated={(rel) => openMovieWithAdGate(rel, false)}
              onMovieEnded={handleMovieEnded}
              onLandscapeChange={setIsLandscapePlayer}
            />
          )}

          {screen.kind === 'series' && activeSeries && (
            <SeriesView
              series={activeSeries}
              adConfig={adConfig}
              initialEpisodeId={screen.episodeId}
              continueWatching={continueWatching}
              downloadedEpisodeIds={downloads.map((d) => d.id)}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSaveProgress={handleSaveSeriesProgress}
              onToggleDownloadEpisode={handleToggleDownloadEpisode}
              onLandscapeChange={setIsLandscapePlayer}
            />
          )}
        </main>
      )}

      {/* Account Creation / Update Modal */}
      <AccountCreateModal
        open={accountModalOpen}
        reasonPrompt={accountModalReason}
        onClose={() => setAccountModalOpen(false)}
        onCreated={handleAccountCreated}
      />

      {/* Private Notifications Modal */}
      <NotificationsModal
        open={notificationsOpen}
        currentUser={currentUser}
        notifications={notifications}
        follows={follows}
        onClose={() => setNotificationsOpen(false)}
        onMarkAllRead={handleMarkNotificationsRead}
        onFollowToggle={handleToggleFollow}
        onOpenCreateAccount={() => {
          setNotificationsOpen(false);
          handleRequireAccount('Create Account to interact');
        }}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Interstitial Ad Modal (never overlaid over an active YouTube video) */}
      <InterstitialAdModal
        open={Boolean(pendingInterstitialAction)}
        unitId={adConfig.interstitialUnitId}
        onClose={() => {
          const action = pendingInterstitialAction;
          setPendingInterstitialAction(null);
          action?.();
        }}
      />

      {/* Bottom Navigation: Strictly 4 tabs: Home, Movies, FunZone, Profile (NO Inbox tab) */}
      {!hideBottomNav && (
        <nav
          aria-label="Primary navigation"
          className="fixed bottom-0 inset-x-0 z-40 bg-[#0F0F10]/95 backdrop-blur-md border-t border-white/10"
        >
          <div className="max-w-3xl mx-auto grid grid-cols-4 h-16">
            {(
              [
                { key: 'home', label: 'Home', icon: Home },
                { key: 'movies', label: 'Movies', icon: Film },
                { key: 'funzone', label: 'FunZone', icon: Flame },
                { key: 'profile', label: 'Profile', icon: User },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigateTo({ kind: 'tab', tab: key })}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active ? 'text-[#E50914]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
