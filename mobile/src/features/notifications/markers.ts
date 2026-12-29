// Tags on ProFit's own notifications, so each feature only ever touches its own.
export const REST_MARKER = 'profit-rest-v1';
export const REMINDER_MARKER = 'profit-reminder-v1';
export const isOurs = (kind: unknown) => kind === REST_MARKER || kind === REMINDER_MARKER;
