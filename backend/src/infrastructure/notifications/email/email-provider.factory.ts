import { appConfig } from "../../../config/env.js";
import { NoopEmailProvider } from "./noop-email.provider.js";
import { ResendEmailProvider } from "./resend-email.provider.js";

const createEmailProvider = () => {
    if (appConfig.email.enabled && appConfig.email.provider === "resend") {
        return new ResendEmailProvider();
    }

    return new NoopEmailProvider();
};

export { createEmailProvider };
