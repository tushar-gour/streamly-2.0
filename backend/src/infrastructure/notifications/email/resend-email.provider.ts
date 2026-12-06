import { appConfig } from "../../../config/env.js";
import { createLogger, serializeError } from "../../logger/logger.js";
import {
    createEmailVerificationTemplate,
    createOtpEmailTemplate,
} from "./email-template.service.js";

const resendLogger = createLogger("resend-email-provider");

class ResendEmailProvider {
    async #send(
        to: string,
        template: { subject: string; text: string; html: string }
    ) {
        const name = appConfig.email.resendFromName;
        const email = appConfig.email.resendFromEmail;
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${appConfig.email.resendApiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                from: name ? `${name} <${email}>` : email,
                to: [to],
                ...template,
            }),
            signal: AbortSignal.timeout(10_000),
        });

        if (!response.ok) {
            // Do not log or expose response bodies that may contain sensitive data.
            throw new Error(
                `Resend email delivery failed (HTTP ${response.status})`
            );
        }
    }

    async sendEmailVerification(payload: {
        userId?: string;
        email?: string;
        username?: string;
        expiresAt?: string;
        token?: string;
    }) {
        if (!payload.email || !payload.token) {
            throw new Error(
                "Email recipient and verification token are required"
            );
        }

        const template = createEmailVerificationTemplate({
            username: payload.username,
            token: payload.token,
            expiresAt: payload.expiresAt,
        });

        try {
            await this.#send(payload.email, template);

            resendLogger.info(
                { userId: payload.userId, provider: "resend" },
                "email verification sent"
            );

            return {
                delivered: true,
                provider: "resend",
            };
        } catch (error) {
            resendLogger.error(
                {
                    userId: payload.userId,
                    error: serializeError(error),
                },
                "resend email delivery failed"
            );
            throw error;
        }
    }

    async sendOtp(payload: {
        userId?: string;
        email?: string;
        username?: string;
        code?: string;
        expiresInMinutes?: number;
        purpose?: string;
    }) {
        if (!payload.email || !payload.code) {
            throw new Error("Email recipient and OTP code are required");
        }

        const template = createOtpEmailTemplate({
            username: payload.username,
            code: payload.code,
            expiresInMinutes: payload.expiresInMinutes || 5,
            purpose: payload.purpose,
        });

        await this.#send(payload.email, template);

        resendLogger.info(
            { userId: payload.userId, provider: "resend" },
            "otp email sent"
        );

        return {
            delivered: true,
            provider: "resend",
        };
    }
}

export { ResendEmailProvider };
