// Cloudflare Worker for Telegram Bot (/start welcome + Mini App button)
// Set secret BOT_TOKEN in Worker settings.
const APP_URL = 'https://bunik110406-hue.github.io/finance-app/';
const AUTHOR_URL = 'https://t.me/nekit_mk';

const WELCOME_TEXT = [
  '✨ <b>Добро пожаловать в «Мои финансы»!</b>',
  '',
  'Бот от <b>@nekit_mk</b>, который поможет спокойно посчитать деньги и навести порядок в бюджете без лишних таблиц.',
  '',
  '<b>Что внутри:</b>',
  '• 📊 Распределение дохода ползунками под себя',
  '• 🧾 Учёт трат, доп. доходов и своих категорий',
  '• 🍽 Подсказка, сколько можно потратить сегодня на еду',
  '• 🎯 Контроль целей и долгов с прогнозом до срока',
  '• 📈 Наглядные графики по дням и категориям',
  '• ☁️ Автосохранение в облаке Telegram',
  '',
  'Жми кнопку ниже и настраивай финансы под себя 👇',
].join('\n');

const SHORT_TEXT = [
  '💰 <b>Мои финансы</b> · бот от <b>@nekit_mk</b>',
  '',
  'Все расчёты и учёт бюджета находятся внутри мини-приложения — нажми кнопку ниже 👇',
].join('\n');

const KEYBOARD = {
  inline_keyboard: [
    [{ text: '💰 Открыть «Мои финансы»', web_app: { url: APP_URL } }],
    [{ text: '✈️ Telegram автора (@nekit_mk)', url: AUTHOR_URL }],
  ],
};

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response('Finance Bot Worker is running.', { status: 200 });
    }
    try {
      const update = await request.json();
      const msg = update.message;
      if (msg && msg.chat && msg.chat.id) {
        const text = String(msg.text || '').trim();
        const isStart = text.startsWith('/start') || text.startsWith('/help');
        await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            text: isStart ? WELCOME_TEXT : SHORT_TEXT,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: KEYBOARD,
          }),
        });
      }
    } catch {}
    return new Response('OK');
  },
};
