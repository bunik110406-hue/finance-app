const FALLBACK_APP_URL = 'https://bunik110406-hue.github.io/finance-app/';
const AUTHOR_URL = 'https://t.me/nekit_mk';

function resolveAppUrl(req) {
  const host = String(req.headers?.host || '');
  if (host.endsWith('.vercel.app')) return `https://${host}/`;
  return FALLBACK_APP_URL;
}

const WELCOME_TEXT = [
  '✨ <b>Добро пожаловать в «Мои финансы»!</b>',
  '',
  'Бот от <b>@nekit_mk</b>, который поможет спокойно посчитать деньги и навести порядок в бюджете без лишних таблиц.',
  '',
  '<b>Что внутри:</b>',
  '• ✨ Встроенный ИИ-помощник — просто напиши словами, и он сам всё настроит',
  '• 🏦 Живой баланс на месяц как в банке + быстрые траты и доходы',
  '• 🎯 Гибкие цели и долги с галочками по месяцам и оплатой наперёд',
  '• 🎛 Плавные ползунки, пресеты и настраиваемый порядок блоков',
  '• 📈 Графики трат, 4 языка и облако Telegram',
  '',
  'Жми кнопку ниже и настраивай финансы под себя 👇',
].join('\n');

const SHORT_TEXT = [
  '💰 <b>Мои финансы</b> · бот от <b>@nekit_mk</b>',
  '',
  'Все расчёты, цели и ИИ-помощник находятся внутри мини-приложения — нажми кнопку ниже 👇',
].join('\n');

function buildKeyboard(appUrl) {
  return {
    inline_keyboard: [
      [{ text: '💰 Открыть «Мои финансы»', web_app: { url: appUrl } }],
      [{ text: '✈️ Telegram автора (@nekit_mk)', url: AUTHOR_URL }],
    ],
  };
}

async function tgApi(token, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

module.exports = async (req, res) => {
  const token = process.env.BOT_TOKEN;
  if (!token) {
    res.status(500).send('BOT_TOKEN is not configured');
    return;
  }

  const appUrl = resolveAppUrl(req);

  // One-tap setup endpoint: GET /api/webhook?setup=1
  if (req.method === 'GET') {
    const host = String(req.headers.host || '');
    if (req.query && req.query.setup === '1' && host.endsWith('.vercel.app')) {
      const webhookUrl = `https://${host}/api/webhook`;
      const [wh, menu] = await Promise.all([
        tgApi(token, 'setWebhook', { url: webhookUrl, allowed_updates: ['message'] }),
        tgApi(token, 'setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: '💰 Финансы',
            web_app: { url: appUrl },
          },
        }),
      ]);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(200).send(
        wh.ok
          ? `<h2>✅ Бот успешно подключён!</h2><p>App URL: <code>${appUrl}</code></p><p>Webhook: <code>${webhookUrl}</code></p><p>Кнопка меню: ${menu.ok ? '✅ установлена' : '⚠️ проверь в @BotFather'}</p><p>Теперь открой своего бота в Telegram и нажми <b>/start</b>.</p>`
          : `<h2>❌ Ошибка подключения</h2><pre>${JSON.stringify(wh)}</pre>`
      );
      return;
    }
    res.status(200).send('Finance Bot Webhook is running.');
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  try {
    const update = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const msg = update.message;
    if (msg && msg.chat && msg.chat.id) {
      const text = String(msg.text || '').trim();
      const isStart = text.startsWith('/start') || text.startsWith('/help');
      await tgApi(token, 'sendMessage', {
        chat_id: msg.chat.id,
        text: isStart ? WELCOME_TEXT : SHORT_TEXT,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: buildKeyboard(appUrl),
      });
    }
  } catch (err) {
    console.error('Webhook error:', err);
  }

  res.status(200).json({ ok: true });
};
