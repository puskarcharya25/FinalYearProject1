export const CHANNEL_NAMES = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

export function timeAgo(iso) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

// For plain dates such as 2027-01-31, which have no time zone.
export const formatDay = (day) => new Date(`${day}T00:00:00Z`)
  .toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

export const rupees = (amount) => `Rs ${amount.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;
