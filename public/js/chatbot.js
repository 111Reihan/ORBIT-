// n8n chat widget (the bot's brain lives in the n8n workflow). Kept in a file so the strict CSP can stay free of inline script.
import { createChat } from 'https://cdn.jsdelivr.net/npm/@n8n/chat/dist/chat.bundle.es.js';

const css = document.createElement('link');
css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/@n8n/chat/dist/style.css';
document.head.appendChild(css);
createChat({ webhookUrl: 'https://reihan111.app.n8n.cloud/webhook/adcfb0e0-8cfe-42e2-8574-c2fd958aaeb2/chat' });
