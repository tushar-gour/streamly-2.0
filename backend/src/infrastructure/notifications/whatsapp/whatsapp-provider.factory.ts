import { NoopWhatsAppProvider } from "./noop-whatsapp.provider.js";

const createWhatsAppProvider = () => new NoopWhatsAppProvider();

export { createWhatsAppProvider };
