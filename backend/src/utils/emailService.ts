import nodemailer from 'nodemailer';
import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';

export interface EmailSendResult {
  mailId: number;
  deliveryStatus: 'SENT' | 'QUEUED_LOCAL' | 'FAILED';
  recipientEmail: string;
  errorMessage?: string;
}

async function logEmailOutbox(params: {
  recipientEmail: string;
  subject: string;
  bodyText: string;
  refType: string;
  refNo: string;
  deliveryStatus: 'SENT' | 'QUEUED_LOCAL' | 'FAILED';
  errorMsg?: string;
  createdBy?: string;
}): Promise<number> {
  let connection: oracledb.Connection | null = null;
  try {
    connection = await getConnection();
    const seqRes = await connection.execute<{ NEXTVAL: number }>(
      `SELECT SEQ_EMAIL_OUTBOX_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
      {},
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    const mailId = Number(seqRes.rows?.[0]?.NEXTVAL || 10001);

    await connection.execute(
      `INSERT INTO T_EMAIL_OUTBOX (
         MAIL_ID, RECIPIENT_EMAIL, SUBJECT, BODY_TEXT, REF_TYPE, REF_NO,
         DELIVERY_STATUS, ERROR_MSG, CREATED_BY, SENT_ON
       ) VALUES (
         :mailId, :recipientEmail, :subject, :bodyText, :refType, :refNo,
         :deliveryStatus, :errorMsg, :createdBy, SYSDATE
       )`,
      {
        mailId,
        recipientEmail: params.recipientEmail,
        subject: params.subject,
        bodyText: params.bodyText,
        refType: params.refType,
        refNo: params.refNo,
        deliveryStatus: params.deliveryStatus,
        errorMsg: params.errorMsg ? params.errorMsg.slice(0, 480) : null,
        createdBy: params.createdBy || 'SYSTEM'
      },
      { autoCommit: true }
    );

    return mailId;
  } finally {
    if (connection) await releaseConnection(connection);
  }
}

export const emailService = {
  /**
   * Sends B2C Portal login credentials (or policy activation notice) to the customer's email.
   * Uses SMTP when configured in .env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM),
   * and always logs a full audit record in T_EMAIL_OUTBOX.
   */
  async sendB2CCredentialsEmail(input: {
    toEmail: string;
    customerName: string;
    policyNo: string;
    tempPassword?: string;
    isNewAccount: boolean;
    createdBy?: string;
  }): Promise<EmailSendResult> {
    const portalUrl = `${process.env.FRONTEND_ORIGIN || 'http://localhost:5173'}/b2c/login`;
    const subject = input.isNewAccount
      ? `Welcome to KINSURE LIFE Customer Portal — Policy ${input.policyNo} Approved`
      : `Policy ${input.policyNo} Approved & Linked to Your KINSURE LIFE Portal`;

    const bodyText = input.isNewAccount
      ? [
          `Dear ${input.customerName},`,
          ``,
          `Congratulations! Your life insurance policy (${input.policyNo}) has been approved and is now IN FORCE.`,
          ``,
          `Your B2C Customer Portal account has been created automatically:`,
          `  Portal URL : ${portalUrl}`,
          `  Login ID   : ${input.toEmail}`,
          `  Password   : ${input.tempPassword}`,
          ``,
          `Please sign in and change your password after your first login to view your Policy Schedule, Premium Statement, and servicing requests.`,
          ``,
          `Warm regards,`,
          `KINSURE LIFE Policy Administration`
        ].join('\n')
      : [
          `Dear ${input.customerName},`,
          ``,
          `Congratulations! Your life insurance policy (${input.policyNo}) has been approved and linked to your existing KINSURE LIFE Customer Portal account.`,
          ``,
          `  Portal URL : ${portalUrl}`,
          `  Login ID   : ${input.toEmail}`,
          ``,
          `Sign in with your existing password to view your Policy Schedule and Premium Statement.`,
          ``,
          `Warm regards,`,
          `KINSURE LIFE Policy Administration`
        ].join('\n');

    const bodyHtml = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
          <h2 style="margin:0;font-size:18px;">KINSURE LIFE — Customer Portal Access</h2>
        </div>
        <div style="padding:24px;color:#334155;font-size:14px;line-height:1.6;">
          <p>Dear <strong>${input.customerName}</strong>,</p>
          <p>Your policy <strong>${input.policyNo}</strong> has been approved and is now <strong>IN FORCE</strong>.</p>
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin:16px 0;">
            <p style="margin:4px 0;"><strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
            <p style="margin:4px 0;"><strong>Login Email:</strong> ${input.toEmail}</p>
            ${
              input.isNewAccount && input.tempPassword
                ? `<p style="margin:4px 0;"><strong>Temporary Password:</strong> <code>${input.tempPassword}</code></p>`
                : `<p style="margin:4px 0;"><em>Use your existing B2C portal password to sign in.</em></p>`
            }
          </div>
          <p>Warm regards,<br/>KINSURE LIFE Policy Administration</p>
        </div>
      </div>
    `;

    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpPort = Number(process.env.SMTP_PORT || 587);
    const smtpSecure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'no-reply@kinsurelife.com';

    let deliveryStatus: 'SENT' | 'QUEUED_LOCAL' | 'FAILED' = 'QUEUED_LOCAL';
    let errorMessage: string | undefined;

    if (smtpHost && smtpUser && smtpPass) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpSecure,
          auth: { user: smtpUser, pass: smtpPass }
        });

        await transporter.sendMail({
          from: smtpFrom,
          to: input.toEmail,
          subject,
          text: bodyText,
          html: bodyHtml
        });
        deliveryStatus = 'SENT';
      } catch (err: any) {
        deliveryStatus = 'FAILED';
        errorMessage = err?.message || 'SMTP delivery failed';
        console.warn(`[EmailService] SMTP send failed for ${input.toEmail}: ${errorMessage}`);
      }
    } else {
      console.log(`[EmailService] SMTP not configured; logged B2C credential email in T_EMAIL_OUTBOX for ${input.toEmail} (Policy ${input.policyNo}).`);
    }

    const mailId = await logEmailOutbox({
      recipientEmail: input.toEmail,
      subject,
      bodyText,
      refType: 'B2C_POLICY_CREDENTIALS',
      refNo: input.policyNo,
      deliveryStatus,
      errorMsg: errorMessage,
      createdBy: input.createdBy || 'SYSTEM'
    });

    return {
      mailId,
      deliveryStatus,
      recipientEmail: input.toEmail,
      errorMessage
    };
  },

  /**
   * Sends B2B Portal login credentials to a newly onboarded Writing Agent's email.
   */
  async sendB2BCredentialsEmail(input: {
    toEmail: string;
    agentName: string;
    agencyCode: string;
    userId: string;
    tempPassword: string;
    orgName: string;
    createdBy?: string;
  }): Promise<EmailSendResult> {
    const portalUrl = `${process.env.FRONTEND_ORIGIN || 'http://localhost:5173'}/b2b/login`;
    const subject = `Welcome to KINSURE LIFE B2B Partner Portal — Agent ${input.agencyCode}`;
    const bodyText = [
      `Dear ${input.agentName},`,
      ``,
      `Your Writing Agent profile (${input.agencyCode}) has been activated under ${input.orgName}.`,
      ``,
      `Your B2B Partner Portal login credentials:`,
      `  Portal URL : ${portalUrl}`,
      `  User ID    : ${input.userId}`,
      `  Login Email: ${input.toEmail}`,
      `  Password   : ${input.tempPassword}`,
      ``,
      `You can sign in with either your User ID or Login Email to generate quotes, submit proposals, and track policies.`,
      ``,
      `Warm regards,`,
      `KINSURE LIFE Agency Administration`
    ].join('\n');

    const bodyHtml = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:#1e3a8a;color:#ffffff;padding:20px 24px;">
          <h2 style="margin:0;font-size:18px;">KINSURE LIFE — B2B Partner Portal Access</h2>
        </div>
        <div style="padding:24px;color:#334155;font-size:14px;line-height:1.6;">
          <p>Dear <strong>${input.agentName}</strong>,</p>
          <p>Your Writing Agent profile (<strong>${input.agencyCode}</strong>) is active under <strong>${input.orgName}</strong>.</p>
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin:16px 0;">
            <p style="margin:4px 0;"><strong>Portal URL:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
            <p style="margin:4px 0;"><strong>User ID:</strong> <code>${input.userId}</code></p>
            <p style="margin:4px 0;"><strong>Login Email:</strong> ${input.toEmail}</p>
            <p style="margin:4px 0;"><strong>Password:</strong> <code>${input.tempPassword}</code></p>
          </div>
          <p>Warm regards,<br/>KINSURE LIFE Agency Administration</p>
        </div>
      </div>
    `;

    const smtpHost = process.env.SMTP_HOST?.trim();
    const smtpPort = Number(process.env.SMTP_PORT || 587);
    const smtpSecure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
    const smtpUser = process.env.SMTP_USER?.trim();
    const smtpPass = process.env.SMTP_PASS?.trim();
    const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'no-reply@kinsurelife.com';

    let deliveryStatus: 'SENT' | 'QUEUED_LOCAL' | 'FAILED' = 'QUEUED_LOCAL';
    let errorMessage: string | undefined;

    if (smtpHost && smtpUser && smtpPass) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpSecure,
          auth: { user: smtpUser, pass: smtpPass }
        });
        await transporter.sendMail({
          from: smtpFrom,
          to: input.toEmail,
          subject,
          text: bodyText,
          html: bodyHtml
        });
        deliveryStatus = 'SENT';
      } catch (err: any) {
        deliveryStatus = 'FAILED';
        errorMessage = err?.message || 'SMTP delivery failed';
      }
    } else {
      console.log(`[EmailService] SMTP not configured; logged B2B agent credentials in T_EMAIL_OUTBOX for ${input.toEmail} (${input.agencyCode}).`);
    }

    const mailId = await logEmailOutbox({
      recipientEmail: input.toEmail,
      subject,
      bodyText,
      refType: 'B2B_AGENT_CREDENTIALS',
      refNo: input.agencyCode,
      deliveryStatus,
      errorMsg: errorMessage,
      createdBy: input.createdBy || 'SYSTEM'
    });

    return {
      mailId,
      deliveryStatus,
      recipientEmail: input.toEmail,
      errorMessage
    };
  }
};
