import { createTransport } from 'nodemailer';
import type { FastifyBaseLogger } from 'fastify';
import type { Locale } from '@wanger/shared';
import type { Env } from '../config/env.ts';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export interface Mailer {
  available: boolean;
  send(mail: Mail): Promise<void>;
}

export function createMailer(env: Env, log: FastifyBaseLogger): Mailer {
  if (env.SMTP_URL) {
    const transport = createTransport(env.SMTP_URL);
    return {
      available: true,
      async send(mail) {
        await transport.sendMail({ from: env.MAIL_FROM, ...mail });
      },
    };
  }
  if (env.NODE_ENV === 'production')
    return { available: false, send: () => Promise.reject(new Error('email is not configured')) };
  // Development convenience: print the message so links can be followed without a mail server.
  return {
    available: true,
    send(mail) {
      log.info({ mail }, 'development email (not sent)');
      return Promise.resolve();
    },
  };
}

const TEXT: Record<Locale, Record<'verify' | 'reset', [string, string]>> = {
  en: {
    verify: [
      'Confirm your email for Wanger Party',
      'Open this link to confirm your email address. It works for 24 hours.',
    ],
    reset: [
      'Reset your Wanger Party password',
      'Open this link to choose a new password. It works for one hour. If you did not ask for this, you can ignore this email.',
    ],
  },
  fa: {
    verify: [
      'ایمیل خود را در ونگر پارتی تأیید کنید',
      'برای تأیید ایمیل این پیوند را باز کنید. پیوند ۲۴ ساعت اعتبار دارد.',
    ],
    reset: [
      'تغییر رمز عبور ونگر پارتی',
      'برای انتخاب رمز تازه این پیوند را باز کنید. پیوند یک ساعت اعتبار دارد. اگر شما درخواست نداده‌اید، این ایمیل را نادیده بگیرید.',
    ],
  },
};
export function accountMail(kind: 'verify' | 'reset', locale: Locale, to: string, link: string): Mail {
  const [subject, body] = TEXT[locale][kind];
  return { to, subject, text: `${body}\n\n${link}\n` };
}
