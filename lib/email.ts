import nodemailer from "nodemailer";
import { env, features } from "./env";

let transport: nodemailer.Transporter | null = null;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Sends an email through SMTP when configured. Without SMTP it prints the email to the server log. */
export async function sendEmail(to: string, subject: string, lines: string[], action?: { label: string; url: string }) {
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1d2433">
<h2 style="color:#ff6f59">Creator Network</h2>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}
${action ? `<p><a href="${esc(action.url)}" style="background:#ff6f59;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${esc(action.label)}</a></p><p style="font-size:12px;color:#667">Or open this link: ${esc(action.url)}</p>` : ""}
<p style="font-size:12px;color:#667">You get this email because you have an account on Creator Network.</p></div>`;
  const text = lines.join("\n\n") + (action ? `\n\n${action.label}: ${action.url}` : "");
  if (!features.email()) {
    console.log(`[email not configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return false;
  }
  try {
    transport ??= nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
      // Fail fast instead of hanging: hosting platforms stop slow requests, which showed people an error page.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transport.sendMail({ from: env.smtp.from, to, subject, text, html });
    return true;
  } catch (e) {
    console.error("Email failed", e);
    return false;
  }
}
