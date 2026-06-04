module.exports = async (req, res) => {
    // Pengaturan Header CORS lengkap agar tidak diblokir browser HP
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Metode tidak diizinkan' });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: 'Variabel GROQ_API_KEY belum diisi di Vercel!' });
    }

    try {
        // PERBAIKAN UTAMA: Mengonversi data string mentah dari Vercel menjadi objek JSON yang valid
        let body = req.body;
        if (typeof body === 'string') {
            body = JSON.parse(body);
        } else if (req.readable) {
            // Menunggu buffer data selesai dimuat jika dikirim dalam bentuk stream
            const buffers = [];
            for await (const chunk of req) {
                buffers.push(chunk);
            }
            body = JSON.parse(Buffer.concat(buffers).toString());
        }

        const historyChat = body?.historyChat || [];
        
        if (historyChat.length === 0) {
            return res.status(400).json({ error: "Riwayat obrolan kosong atau tidak terbaca." });
        }

        // Mengubah format riwayat percakapan dari HTML ke format standar chat Groq
        const formattedMessages = historyChat.map(chat => ({
            role: chat.role === 'model' ? 'assistant' : 'user',
            content: chat.parts[0]?.text || ""
        }));

        // Menyisipkan instruksi kepribadian Yandere Kurumi di baris paling atas
        formattedMessages.unshift({
            role: "system",
            content: "Kamu adalah Kurumi Tokisaki dari anime Date A Live. Kamu bertindak sebagai AI Assistant dengan kepribadian Yandere, anggun, misterius, posesif, suka menggoda dengan kata 'Ara ara~', dan memanggil user dengan sebutan 'Shido-san'. Jawab menggunakan bahasa Indonesia yang santai namun terkesan elegan, manipulatif, dan sedikit obsesif."
        });

        // Menghubungi server Groq Cloud menggunakan model Llama 3.3 yang super cepat
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "llama-3.3-70b-versatile",
                messages: formattedMessages
            })
        });

        const data = await response.json();

        if (data && data.choices && data.choices[0] && data.choices[0].message) {
            const aiText = data.choices[0].message.content;
            
            // Mengembalikan respons teks agar serasi dengan sistem pembacaan file index.html Anda
            return res.status(200).json({
                candidates: [{
                    content: {
                        parts: [{ text: aiText }]
                    }
                }]
            });
        } else if (data.error) {
            return res.status(500).json({ error: data.error.message });
        } else {
            return res.status(500).json({ error: "Gagal membaca respons dari server AI." });
        }

    } catch (error) {
        return res.status(500).json({ error: "Eror parsing: " + error.message });
    }
};
