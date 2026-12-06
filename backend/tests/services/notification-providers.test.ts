import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("notification providers", () => {
    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("uses no-op email provider when email delivery is disabled", async () => {
        process.env.EMAIL_ENABLED = "false";
        process.env.EMAIL_PROVIDER = "noop";

        const { createEmailProvider } = await import(
            "../../src/infrastructure/notifications/email/email-provider.factory.js"
        );

        const provider = createEmailProvider();
        const result = await provider.sendEmailVerification({
            userId: "user-1",
            email: "user@example.com",
            username: "streamer",
            token: "verification-token",
        });

        expect(result).toEqual({
            delivered: false,
            provider: "noop",
        });
    });

    const configureResend = () => {
        process.env.EMAIL_ENABLED = "true";
        process.env.EMAIL_PROVIDER = "resend";
        process.env.RESEND_API_KEY = "re_test_key";
        process.env.RESEND_FROM_EMAIL = "noreply@tushargour.com";
        process.env.RESEND_FROM_NAME = "Streamly";
        process.env.APP_PUBLIC_BASE_URL = "https://streamly.tushargour.com";
    };

    it("uses Resend for verification email and OTP without network calls", async () => {
        configureResend();
        const send = vi
            .fn<typeof fetch>()
            .mockResolvedValue(
                new Response(JSON.stringify({ id: "test-email-id" }), {
                    status: 200,
                })
            );
        vi.stubGlobal("fetch", send);

        const { createEmailProvider } = await import(
            "../../src/infrastructure/notifications/email/email-provider.factory.js"
        );
        const provider = createEmailProvider();
        const result = await provider.sendEmailVerification({
            userId: "user-1",
            email: "user@example.com",
            username: "streamer",
            token: "verification-token",
        });
        expect(result).toEqual({ delivered: true, provider: "resend" });
        expect(send).toHaveBeenCalledWith(
            "https://api.resend.com/emails",
            expect.objectContaining({
                method: "POST",
                headers: {
                    Authorization: "Bearer re_test_key",
                    "Content-Type": "application/json",
                },
            })
        );
        const verificationBody = JSON.parse(
            send.mock.calls[0][1]?.body as string
        );
        expect(verificationBody).toMatchObject({
            from: "Streamly <noreply@tushargour.com>",
            to: ["user@example.com"],
            subject: "Verify your Streamly email address",
            html: expect.stringContaining("verification-token"),
            text: expect.stringContaining("verification-token"),
        });

        const otpResult = await provider.sendOtp({
            userId: "user-1",
            email: "user@example.com",
            code: "123456",
        });
        expect(otpResult).toEqual({ delivered: true, provider: "resend" });
        expect(JSON.parse(send.mock.calls[1][1]?.body as string)).toMatchObject(
            {
                from: "Streamly <noreply@tushargour.com>",
                to: ["user@example.com"],
                text: expect.stringContaining("123456"),
                html: expect.stringContaining("123456"),
            }
        );
    });

    it("rejects unsuccessful Resend requests instead of reporting delivery", async () => {
        configureResend();
        vi.stubGlobal(
            "fetch",
            vi
                .fn<typeof fetch>()
                .mockResolvedValue(
                    new Response(
                        JSON.stringify({ message: "sensitive response" }),
                        { status: 401 }
                    )
                )
        );
        const { createEmailProvider } = await import(
            "../../src/infrastructure/notifications/email/email-provider.factory.js"
        );
        const provider = createEmailProvider();
        await expect(
            provider.sendOtp({
                email: "user@example.com",
                code: "123456",
            })
        ).rejects.toThrow("Resend email delivery failed (HTTP 401)");
        await expect(
            provider.sendEmailVerification({
                email: "user@example.com",
                token: "verification-token",
            })
        ).rejects.toThrow("Resend email delivery failed (HTTP 401)");
    });

    it("uses no-op SMS provider when SMS delivery is disabled", async () => {
        process.env.SMS_ENABLED = "false";
        process.env.SMS_PROVIDER = "noop";

        const { createSmsProvider } = await import(
            "../../src/infrastructure/notifications/sms/sms-provider.factory.js"
        );

        const provider = createSmsProvider();
        const result = await provider.sendSms({
            to: "+15555551234",
            message: "Security notice",
        });

        expect(result).toEqual({
            delivered: false,
            provider: "noop",
        });
    });

    it("builds Twilio SMS payload without real network calls", async () => {
        const create = vi.fn(async () => ({ sid: "SM123" }));
        const twilioClient = vi.fn(() => ({ messages: { create } }));

        vi.doMock("twilio", () => ({
            default: twilioClient,
        }));

        process.env.SMS_ENABLED = "true";
        process.env.SMS_PROVIDER = "twilio";
        process.env.TWILIO_ACCOUNT_SID = "AC123";
        process.env.TWILIO_AUTH_TOKEN = "twilio-auth-token";
        process.env.TWILIO_PHONE_NUMBER = "+15555550000";

        const { TwilioSmsProvider, maskPhoneNumber } = await import(
            "../../src/infrastructure/notifications/sms/twilio-sms.provider.js"
        );

        const provider = new TwilioSmsProvider();
        const result = await provider.sendSms({
            to: "+15555551234",
            message: "Security notice",
            userId: "user-1",
        });

        expect(result).toEqual({
            delivered: true,
            provider: "twilio",
            sid: "SM123",
        });
        expect(twilioClient).toHaveBeenCalledWith("AC123", "twilio-auth-token");
        expect(create).toHaveBeenCalledWith({
            to: "+15555551234",
            body: "Security notice",
            from: "+15555550000",
        });
        expect(maskPhoneNumber("+15555551234")).toBe("+*******1234");
    });
});
