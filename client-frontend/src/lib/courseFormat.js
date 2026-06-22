export const formatDuration = (seconds, fallback = 'Duration unavailable') => {
  if (!seconds || seconds <= 0) return fallback;
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!hours) return `${minutes} min`;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
};

export const formatPublishedDate = (value) => {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

export const truncate = (value, length = 120) => {
  const text = String(value || '').trim();
  if (text.length <= length) return text;
  return `${text.slice(0, length).trimEnd()}…`;
};
