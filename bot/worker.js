// Optional free Cloudflare Worker for Telegram Bot /start welcome button.
// Set env secret BOT_TOKEN in Cloudflare Workers and point webhook here.
const APP_URL = 'https://bunik110406-hue.github.io/finance-app/';

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response('OK', { status: 200 });
    }
    try {
      const update = await request.json();
      const msg = update.message;
      if (!msg || !msg.chat) return new Response('OK');
      const text = (msg.text || '').trim();
      if (text.startsWith('/start') || text.startsWith('/app')) {
        await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            text: '💰 <b>Мои финансы</b>\n\nНастрой бюджет, обязательные траты, цели и категории под себя — всё сохраняется автоматически в облаке Telegram.\n\nceo — @nekit_mk',
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: '📊 Открыть Мои финансы', web_app: { url: APP_URL } }],
                [{ text: '✈️ Связаться с CEO (@nekit_mk)', url: 'https://t.me/nekit_mk' }],
              ],
            },
          }),
        });
      }
    } catch {}
    return new Response('OK');
  },
};
