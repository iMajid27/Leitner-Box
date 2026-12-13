import { MS_PER_DAY, MS_PER_MINUTE } from './leitner';

const MS_PER_HOUR = 60 * MS_PER_MINUTE;

/**
 * نمایش خوانای تاریخ و ساعت به فرمت فارسی
 */
export function formatDateTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

/**
 * نمایش فاصله باقی‌مانده تا زمان مرور بعدی
 */
export function formatRelativeReviewTime(
  nextReviewAt: number,
  now: number = Date.now()
): string {
  const diff = nextReviewAt - now;
  if (diff <= 0) {
    return 'هم‌اکنون آماده مرور';
  }

  if (diff < MS_PER_MINUTE) {
    const seconds = Math.max(1, Math.ceil(diff / 1000));
    return `${seconds} ثانیه دیگر`;
  }

  if (diff < MS_PER_HOUR) {
    const minutes = Math.ceil(diff / MS_PER_MINUTE);
    return `${minutes} دقیقه دیگر`;
  }

  if (diff < MS_PER_DAY) {
    const hours = Math.floor(diff / MS_PER_HOUR);
    const remainingMinutes = Math.round((diff % MS_PER_HOUR) / MS_PER_MINUTE);
    if (remainingMinutes === 0) {
      return `${hours} ساعت دیگر`;
    }
    return `${hours} ساعت و ${remainingMinutes} دقیقه دیگر`;
  }

  const days = Math.floor(diff / MS_PER_DAY);
  const remainingHours = Math.round((diff % MS_PER_DAY) / MS_PER_HOUR);
  if (remainingHours === 0) {
    return `${days} روز دیگر`;
  }
  return `${days} روز و ${remainingHours} ساعت دیگر`;
}

/**
 * نمایش مدت‌زمان جلسه مطالعه به شکل خوانا
 */
export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes === 0) {
    return `${seconds} ثانیه`;
  }
  if (seconds === 0) {
    return `${minutes} دقیقه`;
  }
  return `${minutes} دقیقه و ${seconds} ثانیه`;
}