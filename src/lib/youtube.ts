export interface ParsedYouTube {
  valid: boolean;
  id: string;
  type: 'video' | 'shorts' | 'playlist';
  canonicalUrl: string;
  embedUrl: string;
  thumbnailUrl: string | null;
  error?: string;
}

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{10,64}$/;

export function parseYouTubeInput(rawInput: string): ParsedYouTube {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      id: '',
      type: 'video',
      canonicalUrl: '',
      embedUrl: '',
      thumbnailUrl: null,
      error: 'Empty YouTube URL or video ID',
    };
  }

  // Raw 11-character video ID
  if (VIDEO_ID_REGEX.test(trimmed)) {
    return {
      valid: true,
      id: trimmed,
      type: 'video',
      canonicalUrl: `https://www.youtube.com/watch?v=${trimmed}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${trimmed}?rel=0&modestbranding=1`,
      thumbnailUrl: `https://i.ytimg.com/vi/${trimmed}/hqdefault.jpg`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return {
      valid: false,
      id: '',
      type: 'video',
      canonicalUrl: '',
      embedUrl: '',
      thumbnailUrl: null,
      error: 'Invalid URL syntax',
    };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const allowedHosts = ['youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com'];
  if (!allowedHosts.includes(host)) {
    return {
      valid: false,
      id: '',
      type: 'video',
      canonicalUrl: '',
      embedUrl: '',
      thumbnailUrl: null,
      error: 'URL must belong to youtube.com or youtu.be',
    };
  }

  // youtu.be/<id>
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    if (VIDEO_ID_REGEX.test(id)) {
      return {
        valid: true,
        id,
        type: 'video',
        canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
        thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
    }
  }

  const segments = parsed.pathname.split('/').filter(Boolean);

  // /shorts/<id>
  if (segments[0] === 'shorts' && segments[1] && VIDEO_ID_REGEX.test(segments[1])) {
    const id = segments[1];
    return {
      valid: true,
      id,
      type: 'shorts',
      canonicalUrl: `https://www.youtube.com/shorts/${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }

  // /embed/<id>
  if (segments[0] === 'embed' && segments[1] && VIDEO_ID_REGEX.test(segments[1])) {
    const id = segments[1];
    return {
      valid: true,
      id,
      type: 'video',
      canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }

  // /watch?v=<id>
  const vParam = parsed.searchParams.get('v');
  if (vParam && VIDEO_ID_REGEX.test(vParam)) {
    return {
      valid: true,
      id: vParam,
      type: 'video',
      canonicalUrl: `https://www.youtube.com/watch?v=${vParam}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${vParam}?rel=0&modestbranding=1`,
      thumbnailUrl: `https://i.ytimg.com/vi/${vParam}/hqdefault.jpg`,
    };
  }

  // /playlist?list=<listId>
  const listParam = parsed.searchParams.get('list');
  if (listParam && PLAYLIST_ID_REGEX.test(listParam)) {
    return {
      valid: true,
      id: listParam,
      type: 'playlist',
      canonicalUrl: `https://www.youtube.com/playlist?list=${listParam}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${listParam}&rel=0`,
      thumbnailUrl: null,
    };
  }

  return {
    valid: false,
    id: '',
    type: 'video',
    canonicalUrl: '',
    embedUrl: '',
    thumbnailUrl: null,
    error: 'Could not extract a valid YouTube video, Shorts, or playlist ID',
  };
}
