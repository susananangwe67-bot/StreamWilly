export type HelpCategory =
  | 'All'
  | 'Watching'
  | 'Downloading'
  | 'Account'
  | 'My List'
  | 'Settings'
  | 'Support';

export const HELP_CATEGORIES: HelpCategory[] = [
  'All',
  'Watching',
  'Downloading',
  'Account',
  'My List',
  'Settings',
  'Support',
];

export interface HelpArticle {
  id: string;
  category: Exclude<HelpCategory, 'All'>;
  question: string;
  answer: string;
  keywords: string[];
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'watch-play',
    category: 'Watching',
    question: 'How to watch movies & series',
    answer:
      'Tap any movie or series poster on Home, Movies, or Series, then press Play. For series, choose a season tab and tap any episode to start watching immediately—no account is required to stream.',
    keywords: ['play', 'stream', 'movie', 'series', 'watch'],
  },
  {
    id: 'watch-subtitles',
    category: 'Watching',
    question: 'How to turn on subtitles / CC',
    answer:
      'Tap the CC button inside the StreamWilly player controls and pick English, Kiswahili, French, Spanish, Arabic, or Off. StreamWilly remembers your choice per movie or series, and you can toggle automatic subtitles in Settings > Playback.',
    keywords: ['cc', 'subtitles', 'captions', 'language'],
  },
  {
    id: 'watch-speed-skip',
    category: 'Watching',
    question: 'How to change video speed & skip 10s',
    answer:
      'Double-tap the left or right side of the player screen (or use arrow keys) to skip back or forward by your configured jump interval (5s, 10s, 15s, or 30s). Use the Speed button in the player or set a default starting speed (0.5x to 2x) in Settings > Playback.',
    keywords: ['speed', 'skip', 'fast forward', 'rewind', '10s'],
  },
  {
    id: 'watch-not-playing',
    category: 'Watching',
    question: 'Video not playing / black screen',
    answer:
      'Check your internet connection, refresh the page, or switch networks if your connection is slow. If the issue keeps happening for a specific movie or episode, tap the Report button below the player so our team can fix the source.',
    keywords: ['black screen', 'error', 'buffering', 'broken', 'not playing'],
  },
  {
    id: 'dl-movie',
    category: 'Downloading',
    question: 'How to download a movie',
    answer:
      'Open any movie details page and tap the red Download Movie button, or tap the quick Download icon on a movie card. By default, videos save inside StreamWilly so you can watch offline anytime on My Downloads.',
    keywords: ['download', 'movie', 'offline', 'save'],
  },
  {
    id: 'dl-series',
    category: 'Downloading',
    question: 'How to download series episodes (Season by Season)',
    answer:
      'Open any series page and tap Download Series at the top. Switch between Season tabs, check individual episodes or tap Select All to pick an entire season, then press Download Selected to download them one by one.',
    keywords: ['series', 'season', 'episodes', 'select all', 'batch'],
  },
  {
    id: 'dl-where',
    category: 'Downloading',
    question: 'Where do downloaded videos go? (My Downloads)',
    answer:
      'Downloaded videos are stored privately inside the app under My Downloads (/my-downloads). If you prefer saving directly to your device Files folder, turn on "Save to Device Files (old way)" inside Settings > Downloads.',
    keywords: ['my downloads', 'folder', 'files', 'where', 'storage'],
  },
  {
    id: 'dl-offline',
    category: 'Downloading',
    question: 'How to watch downloaded videos offline',
    answer:
      'Open My Downloads from the menu or Settings > Downloads, find any title marked Downloaded, and tap Play Offline. It plays straight from local app storage even when you have no internet connection.',
    keywords: ['offline', 'no internet', 'airplane', 'play offline'],
  },
  {
    id: 'dl-failed',
    category: 'Downloading',
    question: 'Download failed or stuck',
    answer:
      'Make sure Wi-Fi is connected if you enabled Wi-Fi Only in Settings, and confirm you have enough free device storage. Try deleting old offline videos in My Downloads and retry.',
    keywords: ['failed', 'stuck', 'not enough space', 'retry', 'wifi'],
  },
  {
    id: 'acc-create',
    category: 'Account',
    question: 'How to create an account',
    answer:
      'Tap Sign Up in the header, enter your Name, Email, and Password, then verify your email with the 6-digit code sent to your inbox. Verification takes less than a minute.',
    keywords: ['signup', 'register', 'create account', 'email'],
  },
  {
    id: 'acc-verify',
    category: 'Account',
    question: "Didn't receive verification code",
    answer:
      'Check your Spam or Promotions folder for an email from StreamWilly. Wait for the 60-second timer on the Verify screen and tap Resend Code to get a fresh 6-digit code (codes expire after 10 minutes).',
    keywords: ['code', 'otp', 'verification', 'email', 'resend'],
  },
  {
    id: 'acc-forgot',
    category: 'Account',
    question: 'Forgot password',
    answer:
      'On the Login screen, tap Forgot Password, enter your email address, and request a 6-digit reset code. Enter the code and your new password on the Reset Password screen.',
    keywords: ['password', 'forgot', 'reset', 'locked out'],
  },
  {
    id: 'acc-delete',
    category: 'Account',
    question: 'How to delete my account',
    answer:
      'Sign in, go to Settings > Account, and tap Delete My Account. Type DELETE in the confirmation prompt to permanently erase your account, My List, Continue Watching, and Download History.',
    keywords: ['delete account', 'remove', 'erase', 'privacy'],
  },
  {
    id: 'list-add',
    category: 'My List',
    question: 'How to save movies to My List',
    answer:
      'Sign in to your free StreamWilly account, then tap the Heart / Add to My List button on any movie card or detail page. Open My List anytime from the top bar or Profile.',
    keywords: ['my list', 'heart', 'favorites', 'bookmark', 'watchlist'],
  },
  {
    id: 'list-continue',
    category: 'My List',
    question: 'How Continue Watching works',
    answer:
      'When you are signed in, StreamWilly saves your playback position every 10 seconds across movies and series episodes. Return to Home to pick up right where you left off on any device.',
    keywords: ['continue watching', 'resume', 'progress', 'history'],
  },
  {
    id: 'list-follow',
    category: 'My List',
    question: 'How to get notified of new episodes (Follow Series)',
    answer:
      'Open any Series page and tap Follow. Whenever new episodes are added to that series, you will receive a notification in the Bell menu at the top of the app.',
    keywords: ['follow', 'bell', 'notifications', 'new episode'],
  },
  {
    id: 'set-wifi',
    category: 'Settings',
    question: 'How to use Wi-Fi only downloads',
    answer:
      'Go to Settings > Downloads and turn ON "Wi-Fi only". If you start a download while on mobile data, StreamWilly will warn you and ask whether to download anyway or cancel.',
    keywords: ['wifi', 'data', 'cellular', 'settings'],
  },
  {
    id: 'set-quality',
    category: 'Settings',
    question: 'How to change video quality & download speed',
    answer:
      'Open Settings > Downloads to pick your Best Quality (360p, 480p, 720p, or 1080p) and Download Speed (Normal, Fast, or Max), plus how many downloads run at once.',
    keywords: ['quality', '720p', '1080p', 'speed', 'downloads at once'],
  },
  {
    id: 'sup-request',
    category: 'Support',
    question: 'How to request a movie or series',
    answer:
      'Browse upcoming trailers in FunZone and tap Request This Movie/Series, or use the Request form when a search returns no results. Requests go straight to the StreamWilly team.',
    keywords: ['request', 'funzone', 'missing movie', 'add'],
  },
  {
    id: 'sup-report',
    category: 'Support',
    question: 'How to report a broken video',
    answer:
      'On any Movie or Series page (or right under the player), tap Report, pick the problem (Video not playing, Wrong movie, Bad quality, Audio problem, or Other), and press Send Report.',
    keywords: ['report', 'broken', 'wrong movie', 'audio'],
  },
  {
    id: 'sup-contact',
    category: 'Support',
    question: 'How to contact us',
    answer:
      'Tap Contact Support below or visit /contact to email support@streamwilly.com, reach us on WhatsApp, or send a direct message—we usually reply within 24 hours.',
    keywords: ['contact', 'support', 'email', 'whatsapp', 'help'],
  },
];

export function filterHelpArticles(
  articles: HelpArticle[],
  category: HelpCategory,
  searchQuery: string
): HelpArticle[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return articles.filter((article) => {
    if (category !== 'All' && article.category !== category) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      article.question,
      article.answer,
      article.category,
      ...article.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
