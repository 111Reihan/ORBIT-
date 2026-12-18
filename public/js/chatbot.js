// n8n chat widget (the bot's brain lives in the n8n workflow). Kept in a file so the strict CSP can stay free of inline script.
import { createChat } from 'https://cdn.jsdelivr.net/npm/@n8n/chat/dist/chat.bundle.es.js';

const css = document.createElement('link');
css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/@n8n/chat/dist/style.css';
css.onload = () => { // our look goes last so it wins over the widget's defaults
  const mine = document.createElement('link'); mine.rel = 'stylesheet'; mine.href = 'css/chatbot.css'; document.head.appendChild(mine);
};
document.head.appendChild(css);
createChat({
  webhookUrl: 'https://reihan111.app.n8n.cloud/webhook/adcfb0e0-8cfe-42e2-8574-c2fd958aaeb2/chat',
  showWelcomeScreen: false,
  initialMessages: ['Meow! Ask me about careers, skills, study doubts or Orbit.'],
  i18n: { en: { title: 'Orbit Buddy', subtitle: '', footer: '', getStarted: 'New chat', inputPlaceholder: 'Ask a doubt…', closeButtonTooltip: 'Close' } },
});
