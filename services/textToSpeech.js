const OpenAI = require("openai");
const fs = require("fs");
const path = require("path");

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// generate speech audio from text using openai tts
async function generateSpeech(text, sessionId, questionIndex) {
  try {
    const mp3 = await openai.audio.speech.create({
      model: "tts-1",           
      voice: "nova",            
      input: text,              
      speed: 1.0                
    });
    const buffer = Buffer.from(await mp3.arrayBuffer());

    // create uploads directory if needed
    const uploadsDir = path.join(__dirname, '..', 'uploads', 'tts-audio');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // save audio file
    const filename = `${sessionId}_q${questionIndex}_${Date.now()}.mp3`;
    const filePath = path.join(uploadsDir, filename);

    fs.writeFileSync(filePath, buffer);

    console.log(`speech generated: ${filename} (${buffer.length} bytes)`);

    return filePath;

  } catch (error) {
    console.error("tts generation failed:", error);
    throw new Error(`Failed to generate speech: ${error.message}`);
  }
}

module.exports = {
  generateSpeech,
};
