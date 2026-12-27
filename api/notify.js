function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatFeedbackHtml({ text = "", form = "", fields = {} }) {
  const phoneMatch = text.match(/phone\s*[:\-]\s*([^\n]+)/i);
  const feedbackMatch = text.match(/feedback\s*[:\-]\s*([\s\S]+)/i);

  const phone = String(fields.phone ?? (phoneMatch ? phoneMatch[1] : "")).trim();
  const feedback = String(
    fields.feedback ?? (feedbackMatch ? feedbackMatch[1] : text)
  ).trim();

  const lines = ["📱 <b>Message Feedback</b>"];

  if (form) {
    lines.push(`Form: <code>${escapeHtml(String(form).trim())}</code>`);
  }
  if (phone) {
    lines.push(`Phone: <code>${escapeHtml(phone)}</code>`);
  }
  lines.push(`Feedback: <code>${escapeHtml(feedback)}</code>`);

  return lines.join("\n");
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed"
    });
  }

  try {
    const { text, form, fields } = req.body || {};

    const hasFieldsFeedback =
      fields &&
      typeof fields === "object" &&
      typeof fields.feedback === "string" &&
      fields.feedback.trim();

    if (
      (typeof text !== "string" || !text.trim()) &&
      !hasFieldsFeedback
    ) {
      return res.status(400).json({
        success: false,
        error: "Message is required"
      });
    }

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
      throw new Error("Telegram environment variables missing");
    }

    const messageHtml = formatFeedbackHtml({ text, form, fields });

    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: messageHtml,
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "✅ Approve", callback_data: "approve" },
                { text: "❌ Reject", callback_data: "reject" }
              ]
            ]
          }
        })
      }
    );

    const result = await telegramResponse.json();

    if (!telegramResponse.ok || !result.ok) {
      console.error("Telegram error:", result);

      return res.status(502).json({
        success: false,
        error: "Telegram delivery failed"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification delivered"
    });

  } catch (error) {
    console.error("API error:", error);

    return res.status(500).json({
      success: false,
      error: "Server notification failed"
    });
  }
};
