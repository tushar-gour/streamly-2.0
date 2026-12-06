import { NoopSmsProvider } from "./noop-sms.provider.js";

const createSmsProvider = () => new NoopSmsProvider();

export { createSmsProvider };
