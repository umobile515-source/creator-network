// Central place to read configuration. Every optional service turns on only when its keys exist.
export const env = {
  appUrl: (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),
  adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  isProd: process.env.NODE_ENV === "production",
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  },
  youtubeKey: process.env.YOUTUBE_API_KEY || "",
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.EMAIL_FROM || "Creator Network <no-reply@example.com>",
  },
  stripe: {
    secret: process.env.STRIPE_SECRET_KEY || "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
    prices: {
      pro: process.env.STRIPE_PRICE_PRO || "",
      studio: process.env.STRIPE_PRICE_STUDIO || "",
    } as Record<string, string>,
  },
  cronSecret: process.env.CRON_SECRET || "",
};

export const features = {
  google: () => !!(env.google.clientId && env.google.clientSecret),
  youtube: () => !!env.youtubeKey,
  email: () => !!env.smtp.host,
  stripe: () => !!env.stripe.secret,
};
