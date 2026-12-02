import nodemailer from "nodemailer";

/**
 * Sends an Exam Cell notification to the recipients' Outlook inbox through
 * the Microsoft 365 SMTP server, from the Exam Cell mailbox set in the
 * environment (Vercel -> Project -> Settings -> Environment Variables):
 *
 *   OUTLOOK_SMTP_USER   mailbox that sends, e.g. examcell@rathinam.in
 *   OUTLOOK_SMTP_PASS   its password / app password (SMTP AUTH must be on)
 *   OUTLOOK_SMTP_HOST   optional, default smtp.office365.com
 *   OUTLOOK_SMTP_PORT   optional, default 587
 *   MAIL_ALLOWED_DOMAIN optional, default rathinam.in
 *
 * Mail only goes to addresses of the university domain.
 */
export const runtime = "nodejs";

const MAX_RECIPIENTS = 10;
const recentByIp = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (recentByIp.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  recentByIp.set(ip, recent);
  return recent.length > 30;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const clip = (value: unknown, max: number) => String(value ?? "").replace(/[\r\n]+/g, " ").slice(0, max);

export async function POST(request: Request) {
  const user = process.env.OUTLOOK_SMTP_USER;
  const pass = process.env.OUTLOOK_SMTP_PASS;
  if (!user || !pass) return Response.json({ sent: false, reason: "mail-not-configured" });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) return Response.json({ sent: false, reason: "rate-limited" }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ sent: false, reason: "bad-request" }, { status: 400 });
  }

  const domain = (process.env.MAIL_ALLOWED_DOMAIN || "rathinam.in").toLowerCase();
  const to = Array.from(
    new Set(
      (Array.isArray(body.to) ? body.to : [])
        .map((e) => String(e || "").trim().toLowerCase())
        .filter((e) => /^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(e) && e.endsWith(`@${domain}`)),
    ),
  ).slice(0, MAX_RECIPIENTS);
  if (to.length === 0) return Response.json({ sent: false, reason: "no-valid-recipient" }, { status: 400 });

  const title = clip(body.title, 200) || "Exam Cell notification";
  const subject = clip(body.subject, 200) || `[Exam Cell] ${title}`;
  const message = String(body.message ?? "").slice(0, 2000);
  const from = clip(body.from, 120);
  const subjectName = clip(body.subjectName, 160);
  const link = /^https?:\/\/[^\s"<>]+$/.test(String(body.link || "")) ? String(body.link) : "";

  const text = [
    title,
    "",
    message,
    subjectName ? `\nSubject: ${subjectName}` : "",
    from ? `From: ${from}` : "",
    link ? `\nOpen the Exam Cell portal: ${link}` : "",
    "\n-- Rathinam Exam Cell (automatic notification)",
  ]
    .filter((line) => line !== "")
    .join("\n");

  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1e293b;max-width:560px">
  <h2 style="font-size:17px;margin:0 0 12px;color:#7c4a1e">${escapeHtml(title)}</h2>
  <p style="margin:0 0 12px;line-height:1.5">${escapeHtml(message)}</p>
  ${subjectName ? `<p style="margin:0 0 4px"><b>Subject:</b> ${escapeHtml(subjectName)}</p>` : ""}
  ${from ? `<p style="margin:0 0 12px"><b>From:</b> ${escapeHtml(from)}</p>` : ""}
  ${link ? `<p style="margin:16px 0"><a href="${escapeHtml(link)}" style="background:#976132;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none">Open Exam Cell Portal</a></p>` : ""}
  <p style="margin-top:20px;font-size:12px;color:#94a3b8">Rathinam Exam Cell - automatic notification</p>
</div>`;

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.OUTLOOK_SMTP_HOST || "smtp.office365.com",
      port: Number(process.env.OUTLOOK_SMTP_PORT || 587),
      secure: false,
      requireTLS: true,
      auth: { user, pass },
    });
    await transporter.sendMail({ from: `"Rathinam Exam Cell" <${user}>`, to, subject, text, html });
    return Response.json({ sent: true, to });
  } catch (error) {
    console.error("notify-mail error:", error);
    return Response.json({ sent: false, reason: "smtp-error" }, { status: 502 });
  }
}
