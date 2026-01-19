require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
app.use(bodyParser.json());

// CONFIGURAZIONE VARIABILI (Dal Server)
const CONFIG = {
    API_KEY: process.env.AI_API_KEY,
    WA_TOKEN: process.env.WA_TOKEN,
    PHONE_ID: process.env.WA_PHONE_ID,
    VERIFY_TOKEN: process.env.WA_VERIFY_TOKEN,
    PROMPT: process.env.SYSTEM_PROMPT || "Sei un assistente utile.",
    PORT: process.env.PORT || 3000
};

// SETUP AI
const genAI = new GoogleGenerativeAI(CONFIG.API_KEY);
const model = genAI.getGenerativeModel({ 
    model: "gemini-1.5-flash",
    systemInstruction: CONFIG.PROMPT
});
const sessions = new Map(); // Memoria temporanea

// LOGICA AI
async function getAIResponse(phone, text) {
    try {
        const history = sessions.get(phone) || [];
        const chat = model.startChat({ history });
        const result = await chat.sendMessage(text);
        return result.response.text();
    } catch (e) { 
        console.error("Errore AI:", e);
        return "Attendi un attimo, sto rielaborando..."; 
    }
}

// LOGICA WHATSAPP
async function sendWhatsApp(to, body) {
    try {
        await axios.post(
            `https://graph.facebook.com/v21.0/${CONFIG.PHONE_ID}/messages`,
            { messaging_product: "whatsapp", to, type: "text", text: { body } },
            { headers: { Authorization: `Bearer ${CONFIG.WA_TOKEN}` } }
        );
    } catch (e) { 
        console.error("Errore Invio WA:", e.response?.data || e.message); 
    }
}

// ROTTA 1: VERIFICA WEBHOOK
app.get("/webhook", (req, res) => {
    if (req.query["hub.mode"] === "subscribe" && 
        req.query["hub.verify_token"] === CONFIG.VERIFY_TOKEN) {
        res.send(req.query["hub.challenge"]);
    } else { res.sendStatus(403); }
});

// ROTTA 2: RICEZIONE MESSAGGI
app.post("/webhook", async (req, res) => {
    res.sendStatus(200); // Rispondi subito OK a Meta
    const msg = req.body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (msg?.text?.body) {
        const reply = await getAIResponse(msg.from, msg.text.body);
        await sendWhatsApp(msg.from, reply);
    }
});

app.listen(CONFIG.PORT, () => console.log("Bot Attivo e pronto."));